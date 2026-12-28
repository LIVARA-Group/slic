import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import { type UpdateSettingsRequest, updateSettingsRequestSchema } from '@repo/shared';
import type { Response } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RecentAuthenticationGuard } from '../passkey/passkey.guard.js';
import { PasskeyService } from '../passkey/passkey.service.js';
import { CurrentAuth } from '../session/session.decorator.js';
import { SESSION_COOKIE_NAME, SessionGuard } from '../session/session.guard.js';
import { SessionService } from '../session/session.service.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
import { SettingsService } from './settings.service.js';

@Controller('auth/settings')
@UseGuards(SessionGuard)
export class SettingsController {
  constructor(
    private readonly passkeyService: PasskeyService,
    private readonly sessionService: SessionService,
    private readonly settingsService: SettingsService,
  ) {}

  @Get('passkeys')
  getAccountPasskeys(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.passkeyService.getAccountPasskeys(auth.session.accountId, auth.session.id);
  }

  @Get('sessions')
  getAccountSessions(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.sessionService.getAccountSessions(auth.session.accountId, auth.session.id);
  }

  @Get('preferences')
  getPreferences(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.settingsService.get(auth.session.accountId);
  }

  @Put('preferences')
  updatePreferences(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(updateSettingsRequestSchema)) body: UpdateSettingsRequest,
  ) {
    return this.settingsService.update(auth.session.accountId, body);
  }

  @Get('export')
  exportAccount(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.settingsService.exportAccount(auth.session.accountId);
  }

  @Delete('account')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RecentAuthenticationGuard)
  async deleteAccount(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.settingsService.deleteAccount(auth.session.accountId);
    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
  }

  @Post('account/deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RecentAuthenticationGuard)
  async deactivateAccount(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.settingsService.deactivateAccount(auth.session.accountId);
    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
  }
}
