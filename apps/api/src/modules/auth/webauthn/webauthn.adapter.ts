import { Injectable, Logger } from '@nestjs/common';
import type { Account, Passkey } from '@repo/database';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { AppConfig } from '../../../platform/config/app-config.js';
import { passkeyRejected } from '../../../platform/http/domain-error.js';

type AllowCredentials = Parameters<typeof generateAuthenticationOptions>[0]['allowCredentials'];

/** The only place that talks to @simplewebauthn/server. */
@Injectable()
export class WebAuthnAdapter {
  private readonly logger = new Logger(WebAuthnAdapter.name);

  constructor(private readonly config: AppConfig) {}

  private get rpID() {
    return this.config.auth.rpId;
  }

  private get origin() {
    return this.config.auth.origin;
  }

  registrationOptions(account: Pick<Account, 'id' | 'username'>, excludeIds: string[] = []) {
    return generateRegistrationOptions({
      rpName: 'SLIC',
      rpID: this.rpID,
      userName: account.username,
      userDisplayName: account.username,
      userID: new Uint8Array(Buffer.from(account.id.replaceAll('-', ''), 'hex')),
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: excludeIds.map((id) => ({ id })),
    });
  }

  authenticationOptions(allowCredentials: AllowCredentials = []) {
    return generateAuthenticationOptions({
      rpID: this.rpID,
      allowCredentials,
      userVerification: 'required',
    });
  }

  /** Returns the values to persist, or throws 400. Library errors never become a 500. */
  async verifyRegistration(response: RegistrationResponseJSON, expectedChallenge: string) {
    const result = await this.guard(() =>
      verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: this.origin,
        expectedRPID: this.rpID,
      }),
    );
    if (!result.verified || !result.registrationInfo) this.reject();
    const { credential, credentialDeviceType, credentialBackedUp } = result.registrationInfo;
    return {
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? response.response.transports ?? [],
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
    };
  }

  /** Returns the passkey columns that change after a successful assertion. */
  async verifyAssertion(
    response: AuthenticationResponseJSON,
    expectedChallenge: string,
    passkey: Passkey,
  ) {
    const result = await this.guard(() =>
      verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: this.origin,
        expectedRPID: this.rpID,
        credential: {
          id: passkey.credentialId,
          publicKey: new Uint8Array(passkey.publicKey),
          counter: passkey.counter,
          transports: passkey.transports,
        },
      }),
    );
    if (!result.verified) this.reject();
    return {
      counter: result.authenticationInfo.newCounter,
      backedUp: result.authenticationInfo.credentialBackedUp,
      lastUsedAt: new Date(),
    };
  }

  private async guard<T>(verify: () => Promise<T>): Promise<T> {
    try {
      return await verify();
    } catch (error) {
      this.logger.warn(`WebAuthn verification failed: ${String(error)}`);
      return this.reject();
    }
  }

  private reject(): never {
    throw passkeyRejected();
  }
}
