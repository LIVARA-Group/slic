import { Injectable } from '@nestjs/common';
import type { PasskeyRegistrationResponse, RecoverAccountRequest } from '@repo/shared';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { invalidRecovery } from '../../../platform/http/domain-error.js';
import { OutboxService } from '../../../platform/outbox/outbox.service.js';
import { AuditLog } from '../../audit/index.js';
import { AccountRepository } from '../../identity/index.js';
import { PasskeyRepository } from '../passkeys/passkey.repository.js';
import { SessionRepository } from '../sessions/session.repository.js';
import { SessionService } from '../sessions/session.service.js';
import type { SessionMetadata } from '../sessions/session.types.js';
import { CeremonyService } from '../webauthn/ceremony.service.js';
import { WebAuthnAdapter } from '../webauthn/webauthn.adapter.js';
import { RecoveryPhraseRepository } from './recovery-phrase.repository.js';
import { RecoveryPhraseService } from './recovery-phrase.service.js';

/** A recovery phrase only grants the right to register a new passkey. */
@Injectable()
export class RecoveryService {
  constructor(
    private readonly ceremony: CeremonyService,
    private readonly webauthn: WebAuthnAdapter,
    private readonly accounts: AccountRepository,
    private readonly phrases: RecoveryPhraseRepository,
    private readonly passkeys: PasskeyRepository,
    private readonly sessionRows: SessionRepository,
    private readonly sessions: SessionService,
    private readonly phraseService: RecoveryPhraseService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditLog,
  ) {}

  async start({ username, phrase }: RecoverAccountRequest): Promise<PasskeyRegistrationResponse> {
    const account = await this.accounts.findByUsername(username);
    if (!account) throw invalidRecovery();
    await this.phraseService.verify(account.id, phrase).catch(() => {
      throw invalidRecovery();
    });

    const options = await this.webauthn.registrationOptions(account);
    const flowId = await this.ceremony.open({
      accountId: account.id,
      challenge: options.challenge,
      purpose: 'recovery',
    });
    return { flowId, options };
  }

  async finish(flowId: string, response: RegistrationResponseJSON, meta: SessionMetadata) {
    const recovered = await this.ceremony.run(flowId, 'recovery', async (challenge, tx) => {
      const accountId = challenge.accountId;
      if (!accountId) throw invalidRecovery();
      const credential = await this.webauthn.verifyRegistration(response, challenge.challenge);
      if (!(await this.phrases.take(tx, accountId))) throw invalidRecovery();

      await this.sessionRows.revoke({ accountId }, tx);
      await this.passkeys.removeAll(tx, accountId);
      await this.accounts.update(tx, accountId, { deactivatedAt: null });
      const passkey = await this.passkeys.insert(tx, { ...credential, accountId });

      const account = await this.accounts.findById(accountId, tx);
      if (account) {
        await this.outbox.enqueue(tx, 'email.notice', {
          to: account.email,
          message: 'Your account was recovered with the recovery phrase.',
        });
      }
      await this.audit.record(tx, { type: 'recovery', accountId, meta });
      return { accountId, passkeyId: passkey.id };
    });

    const { token } = await this.sessions.create(recovered.accountId, meta, recovered.passkeyId);
    return { token };
  }
}
