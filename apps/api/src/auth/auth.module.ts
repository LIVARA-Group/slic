import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AccountService } from './account/account.service.js';
import { AuthController } from './auth.controller.js';
import { ChallengeStoreService } from './challenge/challenge.service.js';
import { EmailVerificationController } from './email/email.verification.controller.js';
import { EmailVerificationService } from './email/email-verification.service.js';
import { GeoIpService } from './geoip/geoip.service.js';
import { PasskeyController } from './passkey/passkey.controller.js';
import { PasskeyService } from './passkey/passkey.service.js';
import { RecoveryPhraseController } from './recovery-phrase/recovery-phrase.controller.js';
import { RecoveryPhraseCrypto } from './recovery-phrase/recovery-phrase.crypto.js';
import { RecoveryPhraseService } from './recovery-phrase/recovery-phrase.service.js';
import { RegistrationFlowService } from './registration/registration-flow.service.js';
import { SessionController } from './session/session.controller.js';
import { SessionGuard } from './session/session.guard.js';
import { SessionService } from './session/session.service.js';
import { SettingsController } from './settings/settings.controller.js';
import { SettingsService } from './settings/settings.service.js';

@Module({
  imports: [EmailModule, StorageModule],
  controllers: [
    AuthController,
    RecoveryPhraseController,
    SessionController,
    EmailVerificationController,
    SettingsController,
    PasskeyController,
  ],
  providers: [
    AccountService,
    PasskeyService,
    RecoveryPhraseService,
    RecoveryPhraseCrypto,
    SessionService,
    SessionGuard,
    EmailVerificationService,
    ChallengeStoreService,
    RegistrationFlowService,
    SettingsService,
    GeoIpService,
  ],
  exports: [SessionService, SessionGuard, EmailVerificationService, RecoveryPhraseCrypto],
})
export class AuthModule {}
