import { Module } from '@nestjs/common';
import { AccountService } from './account/account.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ChallengeStoreService } from './challenge/challenge.service.js';
import { EmailService } from './email/email.service.js';
import { EmailVerificationService } from './email/email-verification.service.js';
import { PasskeyService } from './passkey/passkey.service.js';
import { RecoveryController } from './recovery/recovery.controller.js';
import { RecoveryService } from './recovery/recovery.service.js';
import { RegistrationFlowService } from './registration/registration-flow.service.js';
import { SessionController } from './session/session.controller.js';
import { SessionGuard } from './session/session.guard.js';
import { SessionService } from './session/session.service.js';

@Module({
  controllers: [AuthController, RecoveryController, SessionController],
  providers: [
    AuthService,
    AccountService,
    PasskeyService,
    RecoveryService,
    SessionService,
    SessionGuard,
    EmailService,
    EmailVerificationService,
    ChallengeStoreService,
    RegistrationFlowService,
  ],
  exports: [SessionService, SessionGuard],
})
export class AuthModule {}
