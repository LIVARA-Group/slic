import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AuthChallenge,
  accounts,
  authChallenges,
  type Database,
  passkeys,
  registrationFlows,
} from '@repo/database';
import type { SignUpAccountRequest } from '@repo/shared';
import {
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Env } from '../../config/env.js';
import { DRIZZLE } from '../../database/database.constants.js';
import { ChallengeStoreService } from '../challenge/challenge.service.js';
import { EmailVerificationService } from '../email/email-verification.service.js';
import { RegistrationFlowService } from '../registration/registration-flow.service.js';
import { SessionService } from '../session/session.service.js';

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
  ) { }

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
}
