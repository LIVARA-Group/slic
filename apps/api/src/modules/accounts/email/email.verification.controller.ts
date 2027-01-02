import { Controller, Param, Post } from '@nestjs/common';
import { Public } from '../../../platform/http/public.decorator.js';
import { type AuthenticatedContext, CurrentAuth } from '../../auth/index.js';
import { EmailVerificationService } from './email-verification.service.js';

@Controller('auth/email-verification')
export class EmailVerificationController {
  constructor(private readonly emailVerification: EmailVerificationService) {}

  @Public()
  @Post(':token/confirm')
  confirm(@Param('token') token: string) {
    return this.emailVerification.confirm(token);
  }

  @Post('resend')
  resend(@CurrentAuth() auth: AuthenticatedContext) {
    return this.emailVerification.resend(auth.accountId);
  }
}
