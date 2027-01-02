import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Database } from '@repo/database';
import {
  type AccountPasskeysResponse,
  accountPasskeysResponseSchema,
  type PasskeyRegistrationResponse,
  type SuccessResponse,
} from '@repo/shared';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import { lastPasskey, passkeyNotFound } from '../../../platform/http/domain-error.js';
import { OutboxService } from '../../../platform/outbox/outbox.service.js';
import { AuditLog } from '../../audit/index.js';
import { AccountRepository } from '../../identity/index.js';
import { SessionRepository } from '../sessions/session.repository.js';
import { CeremonyService } from '../webauthn/ceremony.service.js';
import { WebAuthnAdapter } from '../webauthn/webauthn.adapter.js';
import { PasskeyRepository } from './passkey.repository.js';

/** Management of the passkeys of a signed-in account. */
@Injectable()
export class PasskeysService {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly passkeys: PasskeyRepository,
    private readonly sessions: SessionRepository,
    private readonly accounts: AccountRepository,
    private readonly ceremony: CeremonyService,
    private readonly webauthn: WebAuthnAdapter,
    private readonly outbox: OutboxService,
    private readonly audit: AuditLog,
  ) {}

  async list(accountId: string, sessionId: string): Promise<AccountPasskeysResponse> {
    const [rows, session] = await Promise.all([
      this.passkeys.listActive(accountId),
      this.sessions.findActive(accountId, sessionId),
    ]);
    if (!session) throw new UnauthorizedException('Session expired or revoked');
    return accountPasskeysResponseSchema.parse({
      items: rows.map((passkey) => ({
        ...passkey,
        lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
        createdAt: passkey.createdAt.toISOString(),
        updatedAt: passkey.updatedAt.toISOString(),
      })),
      activePasskey: session.passkeyId,
    });
  }

  async startAdd(accountId: string, sessionId: string): Promise<PasskeyRegistrationResponse> {
    const account = await this.accounts.findById(accountId);
    if (!account) throw new UnauthorizedException('Account not found');
    const existing = await this.passkeys.listActive(accountId);
    const options = await this.webauthn.registrationOptions(
      account,
      existing.map((p) => p.credentialId),
    );
    const flowId = await this.ceremony.open({
      accountId,
      sessionId,
      challenge: options.challenge,
      purpose: 'passkey-registration',
    });
    return { flowId, options };
  }

  async finishAdd(
    accountId: string,
    sessionId: string,
    flowId: string,
    response: RegistrationResponseJSON,
  ): Promise<SuccessResponse> {
    await this.ceremony.run(
      flowId,
      'passkey-registration',
      async (challenge, tx) => {
        if (!(await this.sessions.findActive(accountId, sessionId, tx))) {
          throw new UnauthorizedException('Session expired or revoked');
        }
        const credential = await this.webauthn.verifyRegistration(response, challenge.challenge);
        // A duplicate active credential raises 23505, which becomes 409.
        await this.passkeys.insert(tx, { ...credential, accountId });
        await this.notify(tx, accountId, 'A new passkey was added to your account.');
        await this.audit.record(tx, { type: 'passkey_added', accountId });
      },
      { accountId, sessionId },
    );
    return { success: true };
  }

  async rename(accountId: string, passkeyId: string, name: string): Promise<SuccessResponse> {
    await this.database.transaction(async (tx) => {
      if (!(await this.passkeys.rename(tx, accountId, passkeyId, name))) throw passkeyNotFound();
      await this.audit.record(tx, { type: 'passkey_renamed', accountId });
    });
    return { success: true };
  }

  async remove(accountId: string, passkeyId: string): Promise<void> {
    await this.database.transaction(async (tx) => {
      // Locking the active passkeys serialises concurrent removals.
      const rows = await this.passkeys.lockAll(tx, accountId);
      if (!rows.some((p) => p.id === passkeyId)) throw passkeyNotFound();
      if (rows.length <= 1) throw lastPasskey();
      await this.sessions.revoke({ accountId, passkeyId }, tx);
      await this.passkeys.update(tx, passkeyId, { deletedAt: new Date() });
      await this.notify(tx, accountId, 'A passkey was removed from your account.');
      await this.audit.record(tx, { type: 'passkey_removed', accountId });
    });
  }

  private async notify(
    tx: Parameters<OutboxService['enqueue']>[0],
    accountId: string,
    message: string,
  ) {
    const account = await this.accounts.findById(accountId, tx);
    if (account) await this.outbox.enqueue(tx, 'email.notice', { to: account.email, message });
  }
}
