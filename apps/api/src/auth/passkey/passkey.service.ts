import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type Account,
  type AuthChallenge,
  accounts,
  authChallenges,
  type Database,
  passkeys,
  registrationFlows,
  type Session,
  sessions,
} from '@repo/database';
import type { AccountPasskeysResponse, SignUpAccountRequest } from '@repo/shared';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Env } from '../../config/env.js';
import { DRIZZLE } from '../../database/database.constants.js';
import { ChallengeStoreService } from '../challenge/challenge.service.js';
import { EmailVerificationService } from '../email/email-verification.service.js';
import { RegistrationFlowService } from '../registration/registration-flow.service.js';
import { SessionService } from '../session/session.service.js';

const AUTHENTICATION_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5m

export interface RequestMetadata {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class PasskeyService {
  private readonly logger = new Logger(PasskeyService.name);

  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
    private readonly challengeStore: ChallengeStoreService,
    private readonly registrationFlow: RegistrationFlowService,
    private readonly sessionService: SessionService,
    private readonly emailVerification: EmailVerificationService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Get account passkeys.
   */
  async getAccountPasskeys(
    accountId: Account['id'],
    sessionId: Session['id'],
  ): Promise<AccountPasskeysResponse> {
    const [accountPasskeys, [session]] = await Promise.all([
      this.database
        .select({
          id: passkeys.id,
          accountId: passkeys.accountId,
          credentialId: passkeys.credentialId,
          counter: passkeys.counter,
          name: passkeys.name,
          transports: passkeys.transports,
          deviceType: passkeys.deviceType,
          backedUp: passkeys.backedUp,
          lastUsedAt: passkeys.lastUsedAt,
          createdAt: passkeys.createdAt,
          updatedAt: passkeys.updatedAt,
        })
        .from(passkeys)
        .where(eq(passkeys.accountId, accountId)),

      this.database
        .select({ passkeyId: sessions.passkeyId })
        .from(sessions)
        .where(and(eq(sessions.id, sessionId), eq(sessions.accountId, accountId)))
        .limit(1),
    ]);

    if (!session) {
      throw new Error('Session not found');
    }

    return {
      items: accountPasskeys.map((passkey) => ({
        ...passkey,
        lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
        createdAt: passkey.createdAt.toISOString(),
        updatedAt: passkey.updatedAt.toISOString(),
      })),
      activePasskey: session.passkeyId,
    };
  }

  /**
   * Starts passkey registration.
   */
  async createRegistration(body: SignUpAccountRequest) {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    // Create temporary registration data.
    const flow = await this.registrationFlow.create(body);

    const options = await generateRegistrationOptions({
      rpName: 'SLIC',
      rpID,
      userName: flow.username,
      userDisplayName: flow.username,
      userID: new Uint8Array(Buffer.from(flow.userId.replaceAll('-', ''), 'hex')),
      attestationType: 'none',

      preferredAuthenticatorType: 'remoteDevice',

      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'preferred',
      },
    });

    // Store challenge separately from account.
    await this.challengeStore.create({
      flowId: flow.flowId,
      accountId: null,
      challenge: options.challenge,
      purpose: 'registration',
      expiresAt: flow.expiresAt,
    });

    return {
      flowId: flow.flowId,
      options,
    };
  }

  /**
   * Verifies passkey registration and creates an account.
   */
  async verifyRegistration(
    flowId: AuthChallenge['flowId'],
    response: RegistrationResponseJSON,
    metadata: RequestMetadata = {},
  ): Promise<{ token: string }> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const expectedOrigin = this.config.get('WEBAUTHN_ORIGIN', {
      infer: true,
    });

    const data = await this.database.transaction(async (tx) => {
      const now = new Date();

      // Lock registration flow.
      const [flow] = await tx
        .select()
        .from(registrationFlows)
        .where(
          and(
            eq(registrationFlows.flowId, flowId),
            isNull(registrationFlows.completedAt),
            gt(registrationFlows.expiresAt, now),
          ),
        )
        .limit(1)
        .for('update');

      if (!flow) {
        throw new BadRequestException('Registration flow expired or invalid');
      }

      // Lock challenge.
      const [challenge] = await tx
        .select()
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.flowId, flowId),
            eq(authChallenges.purpose, 'registration'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, now),
          ),
        )
        .limit(1)
        .for('update');

      if (!challenge) {
        throw new BadRequestException('Registration challenge expired or invalid');
      }

      // Verify WebAuthn response.
      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin,
        expectedRPID: rpID,
      });

      if (!verification.verified || !verification.registrationInfo) {
        throw new BadRequestException('Passkey registration failed');
      }

      const { credential, credentialDeviceType, credentialBackedUp } =
        verification.registrationInfo;

      // Create account only after successful verification.
      const [createdAccount] = await tx
        .insert(accounts)
        .values({
          id: flow.userId,
          username: flow.username,
          email: flow.email,
        })
        .returning();

      if (!createdAccount) {
        throw new ConflictException('Unable to create account');
      }

      // Save Passkey.
      const [createdPasskey] = await tx
        .insert(passkeys)
        .values({
          accountId: createdAccount.id,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey),
          counter: credential.counter,
          transports: credential.transports ?? response.response.transports ?? [],
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
        })
        .returning();

      if (!createdPasskey) {
        throw new ConflictException('Unable to create passkey');
      }

      // Consume challenge.
      await tx
        .update(authChallenges)
        .set({
          consumedAt: now,
        })
        .where(eq(authChallenges.id, challenge.id));

      // Complete registration flow.
      await tx
        .update(registrationFlows)
        .set({
          completedAt: now,
        })
        .where(eq(registrationFlows.id, flow.id));

      return {
        account: createdAccount,
        passkey: createdPasskey,
      };
    });

    // Send email-verification
    try {
      await this.emailVerification.send(data.account.id);
    } catch (error) {
      this.logger.error(
        `Failed to send verification email for account ${data.account.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    // Create session.
    const { token } = await this.sessionService.create(
      data.passkey.accountId,
      metadata,
      data.passkey.id,
    );

    return { token };
  }

  /**
   * Starts username-based passkey authentication.
   */
  async createAuthentication(username: Account['username']) {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const account = await this.database.query.accounts.findFirst({
      where: eq(accounts.username, username),
      columns: {
        id: true,
      },
    });

    if (!account) {
      throw new UnauthorizedException('Invalid username or passkey');
    }

    const credentials = await this.database
      .select({
        credentialId: passkeys.credentialId,
        transports: passkeys.transports,
      })
      .from(passkeys)
      .where(eq(passkeys.accountId, account.id));

    if (credentials.length === 0) {
      throw new UnauthorizedException('Invalid username or passkey');
    }

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: credentials.map((credential) => ({
        id: credential.credentialId,
      })),
      userVerification: 'required',
    });

    const flowId = randomUUID();

    const expiresAt = new Date(Date.now() + AUTHENTICATION_CHALLENGE_TTL_MS);

    await this.challengeStore.create({
      flowId,
      accountId: account.id,
      challenge: options.challenge,
      purpose: 'authentication',
      expiresAt,
    });

    return {
      flowId,
      options,
    };
  }

  /**
   * Starts discoverable passkey authentication.
   */
  async createDiscoverableAuthentication() {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [],
      userVerification: 'required',
    });

    const flowId = randomUUID();

    const expiresAt = new Date(Date.now() + AUTHENTICATION_CHALLENGE_TTL_MS);

    await this.challengeStore.create({
      flowId,
      accountId: null,
      challenge: options.challenge,
      purpose: 'authentication',
      expiresAt,
    });

    return {
      flowId,
      options,
    };
  }

  /**
   * Verifies username-based passkey authentication.
   */
  async verifyAuthentication(
    flowId: AuthChallenge['flowId'],
    response: AuthenticationResponseJSON,
    metadata: RequestMetadata = {},
  ): Promise<{ token: string }> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const expectedOrigin = this.config.get('WEBAUTHN_ORIGIN', {
      infer: true,
    });

    const data = await this.database.transaction(async (tx) => {
      const now = new Date();

      // Lock authentication challenge.
      const [challenge] = await tx
        .select()
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.flowId, flowId),
            eq(authChallenges.purpose, 'authentication'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, now),
          ),
        )
        .limit(1)
        .for('update');

      if (!challenge) {
        throw new UnauthorizedException('Invalid or expired authentication');
      }

      // Find credential.
      const conditions = [eq(passkeys.credentialId, response.id)];

      if (challenge.accountId) {
        conditions.push(eq(passkeys.accountId, challenge.accountId));
      }

      const [credential] = await tx
        .select()
        .from(passkeys)
        .where(and(...conditions))
        .limit(1)
        .for('update');

      if (!credential) {
        throw new UnauthorizedException('Invalid username or passkey');
      }

      // Verify userHandle for discoverable authentication.
      if (!challenge.accountId) {
        const userHandle = response.response.userHandle;

        if (!userHandle) {
          throw new UnauthorizedException('Missing passkey user handle');
        }

        // Must match the userID used during registration.
        const receivedUserId = Buffer.from(userHandle, 'base64url');
        const expectedUserId = Buffer.from(credential.accountId.replaceAll('-', ''), 'hex');

        if (!receivedUserId.equals(expectedUserId)) {
          throw new UnauthorizedException('Passkey account mismatch');
        }
      }

      // Verify WebAuthn authentication response.
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: credential.credentialId,
          publicKey: new Uint8Array(credential.publicKey),
          counter: credential.counter,
          transports: credential.transports,
        },
      });

      if (!verification.verified) {
        throw new UnauthorizedException('Passkey authentication failed');
      }

      const { authenticationInfo } = verification;

      // Update credential counter and backup state.
      await tx
        .update(passkeys)
        .set({
          counter: authenticationInfo.newCounter,
          backedUp: authenticationInfo.credentialBackedUp,
        })
        .where(eq(passkeys.credentialId, credential.credentialId));

      // Consume challenge.
      await tx
        .update(authChallenges)
        .set({
          consumedAt: now,
        })
        .where(eq(authChallenges.id, challenge.id));

      return {
        accountId: credential.accountId,
        passkeyId: credential.id,
      };
    });

    // Create session after successful verification.
    const { token } = await this.sessionService.create(data.accountId, metadata, data.passkeyId);

    return { token };
  }

  async createReauthentication(accountId: Account['id'], sessionId: Session['id']) {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const [session] = await this.database
      .select({
        passkeyId: sessions.passkeyId,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.accountId, accountId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!session?.passkeyId) {
      throw new UnauthorizedException('Session passkey not found');
    }

    const [credential] = await this.database
      .select({
        credentialId: passkeys.credentialId,
        transports: passkeys.transports,
      })
      .from(passkeys)
      .where(and(eq(passkeys.id, session.passkeyId), eq(passkeys.accountId, accountId)))
      .limit(1);

    if (!credential) {
      throw new UnauthorizedException('Passkey not found');
    }

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [
        {
          id: credential.credentialId,
          transports: credential.transports,
        },
      ],
      userVerification: 'required',
    });

    const flowId = randomUUID();
    const expiresAt = new Date(Date.now() + AUTHENTICATION_CHALLENGE_TTL_MS);

    await this.challengeStore.create({
      flowId,
      accountId,
      sessionId,
      challenge: options.challenge,
      purpose: 'reauthentication',
      expiresAt,
    });

    return { flowId, options };
  }

  async verifyReauthentication(
    accountId: Account['id'],
    sessionId: Session['id'],
    flowId: AuthChallenge['flowId'],
    response: AuthenticationResponseJSON,
  ): Promise<void> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const expectedOrigin = this.config.get('WEBAUTHN_ORIGIN', {
      infer: true,
    });

    await this.database.transaction(async (tx) => {
      const now = new Date();

      // Lock challenge.
      const [challenge] = await tx
        .select()
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.flowId, flowId),
            eq(authChallenges.accountId, accountId),
            eq(authChallenges.sessionId, sessionId),
            eq(authChallenges.purpose, 'reauthentication'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, now),
          ),
        )
        .limit(1)
        .for('update');

      if (!challenge) {
        throw new UnauthorizedException('Invalid or expired reauthentication');
      }

      // Get the passkey associated with current session.
      const [session] = await tx
        .select({
          passkeyId: sessions.passkeyId,
        })
        .from(sessions)
        .where(
          and(
            eq(sessions.id, sessionId),
            eq(sessions.accountId, accountId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        )
        .limit(1);

      if (!session?.passkeyId) {
        throw new UnauthorizedException('Session passkey not found');
      }

      // Lock passkey.
      const [credential] = await tx
        .select()
        .from(passkeys)
        .where(
          and(
            eq(passkeys.id, session.passkeyId),
            eq(passkeys.accountId, accountId),
            eq(passkeys.credentialId, response.id),
          ),
        )
        .limit(1)
        .for('update');

      if (!credential) {
        throw new UnauthorizedException('Invalid passkey');
      }

      // Verify WebAuthn assertion.
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: credential.credentialId,
          publicKey: new Uint8Array(credential.publicKey),
          counter: credential.counter,
          transports: credential.transports,
        },
      });

      if (!verification.verified) {
        throw new UnauthorizedException('Passkey verification failed');
      }

      const { authenticationInfo } = verification;

      // Update passkey verification state.
      await tx
        .update(passkeys)
        .set({
          counter: authenticationInfo.newCounter,
          backedUp: authenticationInfo.credentialBackedUp,
          lastUsedAt: now,
        })
        .where(eq(passkeys.id, credential.id));

      // Consume challenge.
      await tx
        .update(authChallenges)
        .set({
          consumedAt: now,
        })
        .where(eq(authChallenges.id, challenge.id));
    });
  }
}
