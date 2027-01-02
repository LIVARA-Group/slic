import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { registrationFlows } from '@repo/database';
import type { PasskeyRegistrationResponse, SignUpAccountRequest } from '@repo/shared';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { OutboxService } from '../../../platform/outbox/outbox.service.js';
import { AuditLog } from '../../audit/index.js';
import { AccountRepository } from '../../identity/index.js';
import { PasskeyRepository } from '../passkeys/passkey.repository.js';
import { SessionService } from '../sessions/session.service.js';
import type { SessionMetadata } from '../sessions/session.types.js';
import { CeremonyService } from '../webauthn/ceremony.service.js';
import { WebAuthnAdapter } from '../webauthn/webauthn.adapter.js';
import { RegistrationFlowService } from './registration-flow.service.js';

@Injectable()
export class SignUpService {
  constructor(
    private readonly flows: RegistrationFlowService,
    private readonly ceremony: CeremonyService,
    private readonly webauthn: WebAuthnAdapter,
    private readonly accounts: AccountRepository,
    private readonly passkeys: PasskeyRepository,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditLog,
  ) {}

  async start(body: SignUpAccountRequest): Promise<PasskeyRegistrationResponse> {
    const email = body.email.toLowerCase();
    if (await this.accounts.isTaken(body.username, email)) {
      throw new ConflictException('Username or email is already registered');
    }
    const flow = await this.flows.create({ username: body.username, email });
    const options = await this.webauthn.registrationOptions({
      id: flow.userId,
      username: flow.username,
    });
    await this.ceremony.open({
      flowId: flow.flowId,
      accountId: null,
      challenge: options.challenge,
      purpose: 'registration',
    });
    return { flowId: flow.flowId, options };
  }

  async finish(flowId: string, response: RegistrationResponseJSON, meta: SessionMetadata) {
    const created = await this.ceremony.run(flowId, 'registration', async (challenge, tx) => {
      const now = new Date();
      const [flow] = await tx
        .update(registrationFlows)
        .set({ completedAt: now })
        .where(
          and(
            eq(registrationFlows.flowId, flowId),
            isNull(registrationFlows.completedAt),
            gt(registrationFlows.expiresAt, now),
          ),
        )
        .returning();
      if (!flow) throw new BadRequestException('Registration flow expired or invalid');

      const credential = await this.webauthn.verifyRegistration(response, challenge.challenge);
      const accountId = flow.userId;
      // A taken username or email raises 23505, which ErrorFilter turns into 409.
      await this.accounts.insert(tx, {
        id: accountId,
        username: flow.username,
        email: flow.email,
      });
      const passkey = await this.passkeys.insert(tx, {
        ...credential,
        accountId,
        lastUsedAt: now,
      });
      await this.outbox.enqueue(tx, 'email.verification', { accountId });
      await this.audit.record(tx, { type: 'sign_up', accountId, meta });
      return { accountId, passkeyId: passkey.id };
    });

    const { token } = await this.sessions.create(created.accountId, meta, created.passkeyId);
    return { token };
  }
}
