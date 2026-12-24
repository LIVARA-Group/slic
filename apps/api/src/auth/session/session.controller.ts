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
  UseGuards,
} from '@nestjs/common';
import type { Session } from '@repo/database';
import type { SuccessResponse } from '@repo/shared';
import type { Request, Response } from 'express';
import { CurrentAuth } from './session.decorator.js';
import { SESSION_COOKIE_NAME, SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';
import type { AuthenticatedContext } from './session.types.js';

@Controller('auth/session')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Get()
  @UseGuards(SessionGuard)
  getCurrentSession(@CurrentAuth() auth: AuthenticatedContext) {
    return {
      authenticated: true,
      accountId: auth.accountId,
      expiresAt: auth.session.expiresAt,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const token = request.cookies?.[SESSION_COOKIE_NAME];

    if (typeof token === 'string') {
      await this.sessionService.revoke(token);
    }

    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return {
      success: true,
    };
  }

  @Post('logout/:sessionId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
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
  @UseGuards(SessionGuard)
  async logoutAll(
    @CurrentAuth() auth: AuthenticatedContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    await this.sessionService.revokeAll(auth.session.accountId);

    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return {
      success: true,
    };
  }
}
