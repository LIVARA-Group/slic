import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Session } from '@repo/database';
import type { SuccessResponse } from '@repo/shared';
import type { Request, Response } from 'express';
import { CurrentAuth } from './session.decorator.js';
import { SessionCookie } from './session-cookie.js';
import { SessionService } from './session.service.js';
import type { AuthenticatedContext } from './session.types.js';

@Controller('auth/session')
export class SessionController {
  constructor(
    private readonly sessionService: SessionService,
    private readonly cookie: SessionCookie,
  ) {}

  @Get()
  getCurrentSession(@CurrentAuth() auth: AuthenticatedContext) {
    return {
      authenticated: true,
      accountId: auth.accountId,
      expiresAt: auth.session.expiresAt,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const token = request.cookies?.[this.cookie.name];

    if (typeof token === 'string') {
      await this.sessionService.revoke(token);
    }

    this.cookie.clear(response);

    return {
      success: true,
    };
  }

  @Post('logout/:sessionId')
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('sessionId', new ParseUUIDPipe({ version: '7' })) sessionId: Session['id'],
  ): Promise<SuccessResponse> {
    await this.sessionService.revokeById(auth.session.accountId, sessionId);

    return {
      success: true,
    };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentAuth() auth: AuthenticatedContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    await this.sessionService.revokeAll(auth.session.accountId);

    this.cookie.clear(response);

    return {
      success: true,
    };
  }
}
