import { isIP } from 'node:net';
import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AuthWhoamiResponse,
  type PasskeyAuthenticationRequest,
  type PasskeyAuthenticationResponse,
  type PasskeyRegistrationRequest,
  type PasskeyRegistrationResponse,
  passkeyAuthenticationRequestSchema,
  passkeyRegistrationRequestSchema,
  type SignInAccountApiRequest,
  type SignUpAccountRequest,
  type SuccessResponse,
  signInAccountApiRequestSchema,
  signUpAccountRequestSchema,
} from '@repo/shared';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { AccountService } from './account/account.service.js';
import { PasskeyService } from './passkey/passkey.service.js';
import { CurrentAuth } from './session/session.decorator.js';
import { SessionGuard } from './session/session.guard.js';
import type { AuthenticatedRequest } from './session/session.types.js';

function getClientIp(request: Request): string | undefined {
  const value = request.headers['x-real-ip'];

  if (typeof value !== 'string') {
    return undefined;
  }

  const ip = value.trim();

  return isIP(ip) !== 0 ? ip : undefined;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accountService: AccountService,
    private readonly passkeyService: PasskeyService,
    private readonly configService: ConfigService,
  ) {}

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

  @Get()
  @UseGuards(SessionGuard)
  whoami(@CurrentAuth() auth: AuthenticatedRequest['auth']): Promise<AuthWhoamiResponse> {
    return this.accountService.whoami(auth.session.accountId);
  }

  @Post('sign-up')
  signUp(
    @Body(new ZodValidationPipe(signUpAccountRequestSchema)) body: SignUpAccountRequest,
  ): Promise<PasskeyRegistrationResponse> {
    return this.accountService.create(body);
  }

  @Post('sign-up/verify')
  async verifyRegistration(
    @Body(new ZodValidationPipe(passkeyRegistrationRequestSchema)) body: PasskeyRegistrationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.passkeyService.verifyRegistration(body.flowId, body.response, {
      userAgent: request.headers['user-agent'],
      ipAddress: getClientIp(request),
    });

    this.setSessionCookie(response, token);

    return { success: true };
  }

  @Post('sign-in')
  signIn(
    @Body(new ZodValidationPipe(signInAccountApiRequestSchema)) body: SignInAccountApiRequest,
  ): Promise<PasskeyAuthenticationResponse> {
    if (!body.username?.trim()) {
      return this.passkeyService.createDiscoverableAuthentication();
    }

    return this.passkeyService.createAuthentication(body.username.trim());
  }

  @Post('sign-in/verify')
  async verifyAuthentication(
    @Body(new ZodValidationPipe(passkeyAuthenticationRequestSchema))
    body: PasskeyAuthenticationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.passkeyService.verifyAuthentication(body.flowId, body.response, {
      userAgent: request.headers['user-agent'],
      ipAddress: getClientIp(request),
    });

    this.setSessionCookie(response, token);

    return { success: true };
  }
}
