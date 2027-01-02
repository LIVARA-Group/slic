import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import {
  type PasskeyRegistrationRequest,
  passkeyRegistrationRequestSchema,
  type RecoverAccountRequest,
  recoverAccountRequestSchema,
  type SuccessResponse,
} from '@repo/shared';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { Public } from '../../../platform/http/public.decorator.js';
import { RateLimit } from '../../../platform/security/rate-limit.guard.js';
import { SessionCookie } from '../sessions/session-cookie.js';
import { RecoveryService } from './recovery.service.js';

@Public()
@Controller('auth/recovery')
export class RecoveryController {
  constructor(
    private readonly recovery: RecoveryService,
    private readonly cookie: SessionCookie,
  ) {}

  @RateLimit('recovery', 5)
  @Post()
  start(@Body(new ZodValidationPipe(recoverAccountRequestSchema)) body: RecoverAccountRequest) {
    return this.recovery.start(body);
  }

  @RateLimit('recovery', 5)
  @Post('verify')
  async finish(
    @Body(new ZodValidationPipe(passkeyRegistrationRequestSchema)) body: PasskeyRegistrationRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SuccessResponse> {
    const { token } = await this.recovery.finish(
      body.flowId,
      body.response,
      this.cookie.metadata(request),
    );
    this.cookie.set(response, token);
    return { success: true };
  }
}
