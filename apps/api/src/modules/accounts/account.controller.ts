import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { AuthWhoamiResponse } from '@repo/shared';
import type { Response } from 'express';
import {
  type AuthenticatedContext,
  CurrentAuth,
  RecentAuthenticationGuard,
  SessionCookie,
} from '../auth/index.js';
import { AccountLifecycleService } from './account-lifecycle.service.js';
import { AccountService } from './account.service.js';

@Controller('auth')
export class AccountController {
  constructor(
    private readonly accounts: AccountService,
    private readonly lifecycle: AccountLifecycleService,
    private readonly cookie: SessionCookie,
  ) {}

  @Get()
  whoami(@CurrentAuth() auth: AuthenticatedContext): Promise<AuthWhoamiResponse> {
    return this.accounts.whoami(auth.accountId);
  }

  @Get('settings/export')
  @UseGuards(RecentAuthenticationGuard)
  export(@CurrentAuth() auth: AuthenticatedContext) {
    return this.lifecycle.export(auth.accountId);
  }

  @Delete('settings/account')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RecentAuthenticationGuard)
  async delete(
    @CurrentAuth() auth: AuthenticatedContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.lifecycle.delete(auth.accountId);
    this.cookie.clear(response);
  }

  @Post('settings/account/deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RecentAuthenticationGuard)
  async deactivate(
    @CurrentAuth() auth: AuthenticatedContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.lifecycle.deactivate(auth.accountId);
    this.cookie.clear(response);
  }
}
