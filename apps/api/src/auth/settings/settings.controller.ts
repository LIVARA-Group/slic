import { Controller, Get, UseGuards } from '@nestjs/common';
import { PasskeyService } from '../passkey/passkey.service.js';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import { SessionService } from '../session/session.service.js';
import type { AuthenticatedRequest } from '../session/session.types.js';

@Controller('auth/settings')
@UseGuards(SessionGuard)
export class SettingsController {
  constructor(
    private readonly passkeyService: PasskeyService,
    private readonly sessionService: SessionService,
  ) {}

  @Get('passkeys')
  getAccountPasskeys(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.passkeyService.getAccountPasskeys(auth.session.accountId, auth.session.id);
  }

  @Get('sessions')
  getAccountSessions(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.sessionService.getAccountSessions(auth.session.accountId, auth.session.id);
  }
}
