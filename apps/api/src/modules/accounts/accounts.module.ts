import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { SettingsModule } from '../settings/index.js';
import { AccountLifecycleService } from './account-lifecycle.service.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';
import { EmailVerificationService } from './email/email-verification.service.js';
import { EmailVerificationController } from './email/email.verification.controller.js';

@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [AccountController, EmailVerificationController],
  providers: [AccountLifecycleService, AccountService, EmailVerificationService],
})
export class AccountsModule {}
