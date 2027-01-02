import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import {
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
import { ZodValidationPipe } from '../../platform/http/zod-validation.pipe.js';
import { Public } from '../../platform/http/public.decorator.js';
import { SessionCookie } from './sessions/session-cookie.js';
import { SignInService } from './sign-in/sign-in.service.js';
import { SignUpService } from './sign-up/sign-up.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly signUps: SignUpService,
    private readonly signIns: SignInService,
    private readonly cookie: SessionCookie,
  ) {}

  @Public()
  @Post('sign-up')
  signUp(
    @Body(new ZodValidationPipe(signUpAccountRequestSchema)) body: SignUpAccountRequest,
  ): Promise<PasskeyRegistrationResponse> {
    return this.signUps.start(body);
  }

  @Public()
  @Post('sign-up/verify')
  async verifyRegistration(
    @Body(new ZodValidationPipe(passkeyRegistrationRequestSchema)) body: PasskeyRegistrationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.signUps.finish(
      body.flowId,
      body.response,
      this.cookie.metadata(request),
    );

    this.cookie.set(response, token);

    return { success: true };
  }

  @Public()
  @Post('sign-in')
  signIn(
    @Body(new ZodValidationPipe(signInAccountApiRequestSchema)) body: SignInAccountApiRequest,
  ): Promise<PasskeyAuthenticationResponse> {
    return this.signIns.start(body.username?.trim() || undefined);
  }

  @Public()
  @Post('sign-in/verify')
  async verifyAuthentication(
    @Body(new ZodValidationPipe(passkeyAuthenticationRequestSchema))
    body: PasskeyAuthenticationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.signIns.finish(
      body.flowId,
      body.response,
      this.cookie.metadata(request),
    );

    this.cookie.set(response, token);

    return { success: true };
  }
}
