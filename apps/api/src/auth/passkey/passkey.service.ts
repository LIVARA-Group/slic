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
} from '@repo/database';
import type { SignUpAccountRequest } from '@repo/shared';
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

const AUTHENTICATION_CHALLENGE_TTL_MS = 5 * 60 * 1000;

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

    const account = await this.database.transaction(async (tx) => {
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
      await tx.insert(passkeys).values({
        accountId: createdAccount.id,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports ?? response.response.transports ?? [],
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
      });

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

      return createdAccount;
    });

    // Send email-verification
    try {
      await this.emailVerification.send(account.id);
    } catch (error) {
      this.logger.error(
        `Failed to send verification email for account ${account.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    // Create session.
    const { token } = await this.sessionService.create(account.id, metadata);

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
        transports: credential.transports,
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
  /**
   * Verifies username-based or discoverable passkey authentication.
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

    const accountId = await this.database.transaction(async (tx) => {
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

      return credential.accountId;
    });

    // Create session after successful verification.
    const { token } = await this.sessionService.create(accountId, metadata);

    return { token };
  }
}
