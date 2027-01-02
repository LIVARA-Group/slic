import { Module } from '@nestjs/common';
import { AuthSettingsController } from './auth-settings.controller.js';
import { AuthController } from './auth.controller.js';
import { PasskeyRepository } from './passkeys/passkey.repository.js';
import { PasskeysController } from './passkeys/passkeys.controller.js';
import { PasskeysService } from './passkeys/passkeys.service.js';
import { ReauthService } from './reauth/reauth.service.js';
import { RecentAuthenticationGuard } from './reauth/recent-auth.guard.js';
import { RecoveryPhraseController } from './recovery/recovery-phrase.controller.js';
import { RecoveryPhraseCrypto } from './recovery/recovery-phrase.crypto.js';
import { RecoveryPhraseRepository } from './recovery/recovery-phrase.repository.js';
import { RecoveryPhraseService } from './recovery/recovery-phrase.service.js';
import { RecoveryController } from './recovery/recovery.controller.js';
import { RecoveryService } from './recovery/recovery.service.js';
import { SessionCookie } from './sessions/session-cookie.js';
import { SessionController } from './sessions/session.controller.js';
import { SessionRepository } from './sessions/session.repository.js';
import { SessionService } from './sessions/session.service.js';
import { SignInService } from './sign-in/sign-in.service.js';
import { RegistrationFlowService } from './sign-up/registration-flow.service.js';
import { SignUpService } from './sign-up/sign-up.service.js';
import { CeremonyService } from './webauthn/ceremony.service.js';
import { ChallengeRepository } from './webauthn/challenge.repository.js';
import { WebAuthnAdapter } from './webauthn/webauthn.adapter.js';

@Module({
  controllers: [
    AuthController,
    AuthSettingsController,
    PasskeysController,
    RecoveryController,
    RecoveryPhraseController,
    SessionController,
  ],
  providers: [
    CeremonyService,
    ChallengeRepository,
    PasskeyRepository,
    PasskeysService,
    ReauthService,
    RecentAuthenticationGuard,
    RecoveryPhraseCrypto,
    RecoveryPhraseRepository,
    RecoveryPhraseService,
    RecoveryService,
    RegistrationFlowService,
    SessionCookie,
    SessionRepository,
    SessionService,
    SignInService,
    SignUpService,
    WebAuthnAdapter,
  ],
  exports: [SessionService, SessionCookie, RecentAuthenticationGuard],
})
export class AuthModule {}
