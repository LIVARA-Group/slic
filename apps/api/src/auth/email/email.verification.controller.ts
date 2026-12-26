import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
import { EmailVerificationService } from './email-verification.service.js';

@Controller('auth/email-verification')
export class EmailVerificationController {
  constructor(private readonly emailVerification: EmailVerificationService) {}

  @Post(':token/confirm')
  confirm(@Param('token') token: string) {
    return this.emailVerification.confirm(token);
  }

  @Post('resend')
  @UseGuards(SessionGuard)
  resend(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.emailVerification.send(auth.session.accountId);
  }
}
