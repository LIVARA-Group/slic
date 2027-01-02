import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { PasskeyAuthenticationResponse } from '@repo/shared';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { invalidCredentials } from '../../../platform/http/domain-error.js';
import { AuditLog } from '../../audit/index.js';
import { PasskeyRepository } from '../passkeys/passkey.repository.js';
import { SessionRepository } from '../sessions/session.repository.js';
import { CeremonyService } from '../webauthn/ceremony.service.js';
import { WebAuthnAdapter } from '../webauthn/webauthn.adapter.js';

@Injectable()
export class ReauthService {
  constructor(
    private readonly ceremony: CeremonyService,
    private readonly webauthn: WebAuthnAdapter,
    private readonly passkeys: PasskeyRepository,
    private readonly sessions: SessionRepository,
    private readonly audit: AuditLog,
  ) {}

  /** Any active passkey of the account may confirm the session. */
  async start(accountId: string, sessionId: string): Promise<PasskeyAuthenticationResponse> {
    const rows = await this.passkeys.listActive(accountId);
    const options = await this.webauthn.authenticationOptions(
      rows.map((p) => ({ id: p.credentialId, transports: p.transports })) as never,
    );
    const flowId = await this.ceremony.open({
      accountId,
      sessionId,
      challenge: options.challenge,
      purpose: 'reauthentication',
    });
    return { flowId, options };
  }

  async finish(
    accountId: string,
    sessionId: string,
    flowId: string,
    response: AuthenticationResponseJSON,
  ): Promise<void> {
    await this.ceremony.run(
      flowId,
      'reauthentication',
      async (challenge, tx) => {
        if (!(await this.sessions.findActive(accountId, sessionId, tx))) {
          throw new UnauthorizedException('Session expired or revoked');
        }
        const passkey = await this.passkeys.lockByCredentialId(tx, response.id, accountId);
        if (!passkey) throw invalidCredentials();
        const usage = await this.webauthn.verifyAssertion(response, challenge.challenge, passkey);
        await this.passkeys.update(tx, passkey.id, usage);
        await this.sessions.markReauthenticated(tx, sessionId);
        await this.audit.record(tx, { type: 'reauth', accountId });
      },
      { accountId, sessionId },
    );
  }
}
