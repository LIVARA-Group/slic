import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import type { PasskeyRegistrationRequest } from '@repo/shared';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
import { RecentAuthenticationGuard } from './passkey.guard.js';
import { PasskeyService } from './passkey.service.js';

@Controller('passkey')
@UseGuards(SessionGuard, RecentAuthenticationGuard)
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  @Post('registration')
  createPasskeyRegistration(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.passkeyService.createPasskeyRegistration(auth.session.accountId, auth.session.id);
  }

  @Post('registration/verify')
  verifyPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body() body: PasskeyRegistrationRequest,
  ) {
    return this.passkeyService.verifyPasskeyRegistration(
      auth.session.accountId,
      auth.session.id,
      body.flowId,
      body.response,
    );
  }
}
