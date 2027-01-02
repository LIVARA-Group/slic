import { Controller, Get } from '@nestjs/common';
import { PasskeysService } from './passkeys/passkeys.service.js';
import { CurrentAuth } from './sessions/session.decorator.js';
import { SessionService } from './sessions/session.service.js';
import type { AuthenticatedContext } from './sessions/session.types.js';

/** Security lists shown on the settings pages. The URLs predate the module split. */
@Controller('auth/settings')
export class AuthSettingsController {
  constructor(
    private readonly passkeys: PasskeysService,
    private readonly sessions: SessionService,
  ) {}

  @Get('passkeys')
  listPasskeys(@CurrentAuth() auth: AuthenticatedContext) {
    return this.passkeys.list(auth.accountId, auth.session.id);
  }

  @Get('sessions')
  listSessions(@CurrentAuth() auth: AuthenticatedContext) {
    return this.sessions.getAccountSessions(auth.accountId, auth.session.id);
  }
}
