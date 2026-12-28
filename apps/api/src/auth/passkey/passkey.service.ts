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
  type Passkey,
  passkeys,
  registrationFlows,
  type Session,
  sessions,
} from '@repo/database';
import {
  type AccountPasskeysResponse,
  accountPasskeysResponseSchema,
  type PasskeyAuthenticationResponse,
  type PasskeyRegistrationResponse,
  type SignUpAccountRequest,
  type SuccessResponse,
  type TokenResponse,
} from '@repo/shared';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { Env } from '../../config/env.js';
import { DRIZZLE } from '../../database/database.constants.js';
import { ChallengeStoreService } from '../challenge/challenge.service.js';
import { EmailVerificationService } from '../email/email-verification.service.js';
import { RegistrationFlowService } from '../registration/registration-flow.service.js';
import { SessionService } from '../session/session.service.js';
import type { SessionMetadata } from '../session/session.types.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5m

type AuthenticationOptionsParams = Parameters<typeof generateAuthenticationOptions>[0];

type RegistrationOptionsParams = Parameters<typeof generateRegistrationOptions>[0];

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

  private async createAuthenticationOptions(params: {
    accountId: Account['id'] | null;
    sessionId?: Session['id'];
    purpose: 'authentication' | 'reauthentication';
    allowCredentials?: AuthenticationOptionsParams['allowCredentials'];
  }): Promise<PasskeyAuthenticationResponse> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: params.allowCredentials ?? [],
      userVerification: 'required',
    });

    const flowId = uuidv7();
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

    await this.challengeStore.create({
      flowId,
      accountId: params.accountId,
      sessionId: params.sessionId,
      challenge: options.challenge,
      purpose: params.purpose,
      expiresAt,
    });

    return { flowId, options };
  }

  private generatePasskeyRegistrationOptions(params: {
    account: Pick<Account, 'id' | 'username'>;
    userVerification: 'preferred' | 'required';
    excludeCredentials?: RegistrationOptionsParams['excludeCredentials'];
  }): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    return generateRegistrationOptions({
      rpName: 'SLIC',
      rpID,
      userName: params.account.username,
      userDisplayName: params.account.username,
      userID: new Uint8Array(Buffer.from(params.account.id.replaceAll('-', ''), 'hex')),
      attestationType: 'none',
      preferredAuthenticatorType: 'remoteDevice',
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: params.userVerification,
      },
      excludeCredentials: params.excludeCredentials,
    });
  }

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
        .where(and(eq(passkeys.accountId, accountId), isNull(passkeys.deletedAt))),

      this.database
        .select({ passkeyId: sessions.passkeyId })
        .from(sessions)
        .where(and(eq(sessions.id, sessionId), eq(sessions.accountId, accountId)))
        .limit(1),
    ]);

    if (!session) {
      throw new Error('Session not found');
    }

    return accountPasskeysResponseSchema.parse({
      items: accountPasskeys.map((passkey) => ({
        ...passkey,
        lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
        createdAt: passkey.createdAt.toISOString(),
        updatedAt: passkey.updatedAt.toISOString(),
      })),
      activePasskey: session.passkeyId,
    });
  }

  /**
   * Starts passkey registration.
   */
  async createRegistration(body: SignUpAccountRequest) {
    // Create temporary registration data.
    const flow = await this.registrationFlow.create(body);

    const options = await this.generatePasskeyRegistrationOptions({
      account: {
        id: flow.userId,
        username: flow.username,
      },
      userVerification: 'preferred',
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
    metadata: SessionMetadata = {},
  ): Promise<TokenResponse> {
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
          lastUsedAt: now,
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
      .where(and(eq(passkeys.accountId, account.id), isNull(passkeys.deletedAt)));

    if (credentials.length === 0) {
      throw new UnauthorizedException('Invalid username or passkey');
    }

    return this.createAuthenticationOptions({
      accountId: account.id,
      purpose: 'authentication',
      allowCredentials: credentials.map((credential) => ({
        id: credential.credentialId,
        transports: credential.transports,
      })),
    });
  }

  /**
   * Starts discoverable passkey authentication.
   */
  createDiscoverableAuthentication() {
    return this.createAuthenticationOptions({
      accountId: null,
      purpose: 'authentication',
    });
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
    metadata: SessionMetadata = {},
  ): Promise<TokenResponse> {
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

      // Find and lock credential.
      const conditions = [eq(passkeys.credentialId, response.id), isNull(passkeys.deletedAt)];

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

      // Update passkey usage metadata.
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

      await tx
        .update(accounts)
        .set({ deactivatedAt: null })
        .where(eq(accounts.id, credential.accountId));

      return {
        accountId: credential.accountId,
        passkeyId: credential.id,
      };
    });

    // Create session after successful verification.
    const { token } = await this.sessionService.create(data.accountId, metadata, data.passkeyId);

    return { token };
  }

  /**
   * Starts passkey reauthentication for the current session.
   */
  async createReauthentication(accountId: Account['id'], sessionId: Session['id']) {
    // Get active session and its passkey.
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

    // Get the passkey associated with this session.
    const [credential] = await this.database
      .select({
        credentialId: passkeys.credentialId,
        transports: passkeys.transports,
      })
      .from(passkeys)
      .where(
        and(
          eq(passkeys.id, session.passkeyId),
          eq(passkeys.accountId, accountId),
          isNull(passkeys.deletedAt),
        ),
      )
      .limit(1);

    if (!credential) {
      throw new UnauthorizedException('Passkey not found');
    }

    return this.createAuthenticationOptions({
      accountId,
      sessionId,
      purpose: 'reauthentication',
      allowCredentials: [
        {
          id: credential.credentialId,
          transports: credential.transports,
        },
      ],
    });
  }

  /**
   * Verifies passkey reauthentication for the current session.
   */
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

      // Lock reauthentication challenge.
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

      // Lock current session.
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
        .limit(1)
        .for('update');

      if (!session?.passkeyId) {
        throw new UnauthorizedException('Session passkey not found');
      }

      // Lock passkey associated with current session.
      const [credential] = await tx
        .select()
        .from(passkeys)
        .where(
          and(
            eq(passkeys.id, session.passkeyId),
            eq(passkeys.accountId, accountId),
            eq(passkeys.credentialId, response.id),
            isNull(passkeys.deletedAt),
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

      // Update passkey usage metadata.
      await tx
        .update(passkeys)
        .set({
          counter: authenticationInfo.newCounter,
          backedUp: authenticationInfo.credentialBackedUp,
          lastUsedAt: now,
        })
        .where(eq(passkeys.id, credential.id));

      // Update reauthentication timestamp for this session only.
      await tx
        .update(sessions)
        .set({
          reauthenticatedAt: now,
        })
        .where(
          and(
            eq(sessions.id, sessionId),
            eq(sessions.accountId, accountId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        );

      // Consume challenge.
      await tx
        .update(authChallenges)
        .set({
          consumedAt: now,
        })
        .where(eq(authChallenges.id, challenge.id));
    });
  }

  /**
   * Starts registration of an additional account passkey.
   */
  async createPasskeyRegistration(
    accountId: Account['id'],
    sessionId: Session['id'],
  ): Promise<PasskeyRegistrationResponse> {
    const [account] = await this.database
      .select({
        id: accounts.id,
        username: accounts.username,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);

    if (!account) {
      throw new UnauthorizedException('Account not found');
    }

    // Get existing credentials to prevent registering them again.
    const existingPasskeys = await this.database
      .select({
        credentialId: passkeys.credentialId,
      })
      .from(passkeys)
      .where(and(eq(passkeys.accountId, accountId), isNull(passkeys.deletedAt)));

    const options = await this.generatePasskeyRegistrationOptions({
      account,
      userVerification: 'required',
      excludeCredentials: existingPasskeys.map((passkey) => ({
        id: passkey.credentialId,
      })),
    });

    const flowId = uuidv7();
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

    await this.challengeStore.create({
      flowId,
      accountId,
      sessionId,
      challenge: options.challenge,
      purpose: 'passkey-registration',
      expiresAt,
    });

    return {
      flowId,
      options,
    };
  }

  /**
   * Verifies and saves an additional account passkey.
   */
  async verifyPasskeyRegistration(
    accountId: Account['id'],
    sessionId: Session['id'],
    flowId: AuthChallenge['flowId'],
    response: RegistrationResponseJSON,
  ): Promise<SuccessResponse> {
    const rpID = this.config.get('WEBAUTHN_RP_ID', {
      infer: true,
    });

    const expectedOrigin = this.config.get('WEBAUTHN_ORIGIN', {
      infer: true,
    });

    await this.database.transaction(async (tx) => {
      const now = new Date();

      // Lock registration challenge.
      const [challenge] = await tx
        .select()
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.flowId, flowId),
            eq(authChallenges.accountId, accountId),
            eq(authChallenges.sessionId, sessionId),
            eq(authChallenges.purpose, 'passkey-registration'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, now),
          ),
        )
        .limit(1)
        .for('update');

      if (!challenge) {
        throw new BadRequestException('Invalid or expired passkey registration');
      }

      // Verify that the session is still active.
      const [session] = await tx
        .select({
          id: sessions.id,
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
        .limit(1)
        .for('update');

      if (!session) {
        throw new UnauthorizedException('Session expired or revoked');
      }

      // Verify WebAuthn registration response.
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

      // Prevent duplicate credential registration.
      const [existingPasskey] = await tx
        .select({
          id: passkeys.id,
        })
        .from(passkeys)
        .where(and(eq(passkeys.credentialId, credential.id), isNull(passkeys.deletedAt)))
        .limit(1);

      if (existingPasskey) {
        throw new ConflictException('Passkey already registered');
      }

      // Save new passkey.
      const [createdPasskey] = await tx
        .insert(passkeys)
        .values({
          accountId,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey),
          counter: credential.counter,
          transports: credential.transports ?? response.response.transports ?? [],
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
        })
        .returning({
          id: passkeys.id,
        });

      if (!createdPasskey) {
        throw new ConflictException('Unable to create passkey');
      }

      // Consume registration challenge.
      await tx
        .update(authChallenges)
        .set({
          consumedAt: now,
        })
        .where(eq(authChallenges.id, challenge.id));
    });

    return { success: true };
  }

  /**
   * Removes an account passkey.
   */
  async removePasskey(accountId: Account['id'], passkeyId: Passkey['id']): Promise<void> {
    await this.database.transaction(async (tx) => {
      const now = new Date();

      // Lock account to serialize passkey mutations.
      const [account] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .limit(1)
        .for('update');

      if (!account) {
        throw new BadRequestException('Account not found');
      }

      // Lock active sessions associated with this passkey.
      await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(
            eq(sessions.accountId, accountId),
            eq(sessions.passkeyId, passkeyId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        )
        .for('update');

      // Lock passkey belonging to account.
      const [passkey] = await tx
        .select({ id: passkeys.id })
        .from(passkeys)
        .where(
          and(
            eq(passkeys.id, passkeyId),
            eq(passkeys.accountId, accountId),
            isNull(passkeys.deletedAt),
          ),
        )
        .limit(1)
        .for('update');

      if (!passkey) {
        throw new BadRequestException('Passkey not found');
      }

      const accountPasskeys = await tx
        .select({ id: passkeys.id })
        .from(passkeys)
        .where(and(eq(passkeys.accountId, accountId), isNull(passkeys.deletedAt)));

      if (accountPasskeys.length <= 1) {
        throw new BadRequestException('Cannot remove the last passkey');
      }

      // Revoke active sessions authenticated with this passkey.
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(sessions.accountId, accountId),
            eq(sessions.passkeyId, passkeyId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        );

      // Revoke passkey.
      await tx
        .update(passkeys)
        .set({
          deletedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(passkeys.id, passkeyId),
            eq(passkeys.accountId, accountId),
            isNull(passkeys.deletedAt),
          ),
        );
    });
  }
}
