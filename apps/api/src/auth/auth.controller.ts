import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SignUpAccountRequest, VerifyRegistrationRequest } from '@repo/shared';
import type { Request, Response } from 'express';
import { AccountService } from './account/account.service.js';
import { PasskeyService } from './passkey/passkey.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accountService: AccountService,
    private readonly passkeyService: PasskeyService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  whoami() {
    return this;
  }

  @Post('sign-up')
  signUp(@Body() body: SignUpAccountRequest) {
    return this.accountService.signUp(body);
  }

  @Post('sign-up/verify')
  async verifyRegistration(
    @Body() body: VerifyRegistrationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { token } = await this.passkeyService.verifyRegistration(body.flowId, body.response, {
      userAgent: request.headers['user-agent'],
      ipAddress: request.ip,
    });

    response.cookie('session', token, {
      httpOnly: true,
      secure: this.configService.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return { success: true };
  }
}
