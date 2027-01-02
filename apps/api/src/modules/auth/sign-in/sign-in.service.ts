import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PasskeyAuthenticationResponse } from '@repo/shared';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { AppConfig } from '../../../platform/config/app-config.js';
import { invalidCredentials } from '../../../platform/http/domain-error.js';
import { AuditLog } from '../../audit/index.js';
import { AccountRepository } from '../../identity/index.js';
import { PasskeyRepository } from '../passkeys/passkey.repository.js';
import { SessionService } from '../sessions/session.service.js';
import type { SessionMetadata } from '../sessions/session.types.js';
import { CeremonyService } from '../webauthn/ceremony.service.js';
import { WebAuthnAdapter } from '../webauthn/webauthn.adapter.js';

@Injectable()
export class SignInService {
  constructor(
    private readonly config: AppConfig,
    private readonly ceremony: CeremonyService,
    private readonly webauthn: WebAuthnAdapter,
    private readonly accounts: AccountRepository,
    private readonly passkeys: PasskeyRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditLog,
  ) {}

  /** Without a username this starts a discoverable sign-in. */
  async start(username?: string): Promise<PasskeyAuthenticationResponse> {
    let accountId: string | null = null;
    let allow: { id: string; transports: string[] }[] = [];

    if (username) {
      const account = await this.accounts.findByUsername(username);
      const rows = account ? await this.passkeys.listActive(account.id) : [];
      accountId = rows[0]?.accountId ?? null;
      allow = rows.map((p) => ({ id: p.credentialId, transports: p.transports }));
      // An unknown name gets a stable fake credential, so the answer reveals nothing.
      if (!allow.length) allow = [this.decoy(username)];
    }

    const options = await this.webauthn.authenticationOptions(allow as never);
    const flowId = await this.ceremony.open({
      accountId,
      challenge: options.challenge,
      purpose: 'authentication',
    });
    return { flowId, options };
  }

  async finish(flowId: string, response: AuthenticationResponseJSON, meta: SessionMetadata) {
    const signedIn = await this.ceremony.run(flowId, 'authentication', async (challenge, tx) => {
      const passkey = await this.passkeys.lockByCredentialId(tx, response.id, challenge.accountId);
      if (!passkey) throw invalidCredentials();

      if (!challenge.accountId) {
        const handle = Buffer.from(response.response?.userHandle ?? '', 'base64url');
        if (!handle.equals(Buffer.from(passkey.accountId.replaceAll('-', ''), 'hex'))) {
          throw invalidCredentials();
        }
      }

      const usage = await this.webauthn.verifyAssertion(response, challenge.challenge, passkey);
      await this.passkeys.update(tx, passkey.id, usage);

      const accountId = passkey.accountId;
      const account = await this.accounts.findById(accountId, tx);
      if (account?.deactivatedAt) {
        await this.accounts.update(tx, accountId, { deactivatedAt: null });
        await this.audit.record(tx, { type: 'account_reactivated', accountId, meta });
      }
      await this.audit.record(tx, { type: 'sign_in', accountId, meta });
      return { accountId, passkeyId: passkey.id };
    });

    const { token } = await this.sessions.create(signedIn.accountId, meta, signedIn.passkeyId);
    return { token };
  }

  private decoy(username: string) {
    const id = createHmac('sha256', this.config.auth.secret)
      .update(`decoy:${username.toLowerCase()}`)
      .digest('base64url');
    return { id, transports: ['internal', 'hybrid'] };
  }
}
