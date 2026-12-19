import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AuthWhoamiResponse,
  PasskeyAuthenticationRequest,
  PasskeyRegistrationRequest,
  SignInAccountRequest,
  SignUpAccountRequest,
  SuccessResponse,
} from '@repo/shared';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import type { Request, Response } from 'express';
import { AccountService } from './account/account.service.js';
import { PasskeyService } from './passkey/passkey.service.js';
import { CurrentAuth } from './session/session.decorator.js';
import { SessionGuard } from './session/session.guard.js';
import type { AuthenticatedRequest } from './session/session.types.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accountService: AccountService,
    private readonly passkeyService: PasskeyService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  whoami(@CurrentAuth() auth: AuthenticatedRequest['auth']): Promise<AuthWhoamiResponse> {
    return this.accountService.whoami(auth.accountId);
  }

  @Post('sign-up')
  signUp(@Body() body: SignUpAccountRequest) {
    return this.accountService.signUp(body);
  }

  @Post('sign-up/verify')
  async verifyRegistration(
    @Body() body: PasskeyRegistrationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.passkeyService.verifyRegistration(body.flowId, body.response, {
      userAgent: request.headers['user-agent'],
      ipAddress: request.ip,
    });

    this.setSessionCookie(response, token);

    return { success: true };
  }

  @Post('sign-in')
  signIn(@Body() body: SignInAccountRequest) {
    if (!body.username?.trim()) {
      return this.passkeyService.createDiscoverableAuthentication();
    }

    return this.passkeyService.createAuthentication(body.username.trim());
  }

  @Post('sign-in/verify')
  async verifyAuthentication(
    @Body() body: PasskeyAuthenticationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.passkeyService.verifyAuthentication(
      body.flowId,
      body.response as AuthenticationResponseJSON,
      {
        userAgent: request.headers['user-agent'],
        ipAddress: request.ip,
      },
    );

    this.setSessionCookie(response, token);

    return { success: true };
  }

  private setSessionCookie(response: Response, token: string): void {
    response.cookie('session', token, {
      httpOnly: true,
      secure:
        this.configService.get('NODE_ENV', {
          infer: true,
        }) === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30d
    });
  }
}
