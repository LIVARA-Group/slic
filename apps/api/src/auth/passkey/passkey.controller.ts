import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Passkey } from '@repo/database';
import {
  type PasskeyAuthenticationRequest,
  type PasskeyRegistrationRequest,
  type PasskeyRegistrationResponse,
  passkeyAuthenticationRequestSchema,
  passkeyRegistrationRequestSchema,
  type SuccessResponse,
} from '@repo/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
import { RecentAuthenticationGuard } from './passkey.guard.js';
import { PasskeyService } from './passkey.service.js';

@Controller('auth/passkey')
@UseGuards(SessionGuard)
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  @Post('reauthentication')
  @HttpCode(HttpStatus.CREATED)
  createReauthentication(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.passkeyService.createReauthentication(auth.session.accountId, auth.session.id);
  }

  @Post('reauthentication/verify')
  @HttpCode(HttpStatus.CREATED)
  verifyReauthentication(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(passkeyAuthenticationRequestSchema))
    body: PasskeyAuthenticationRequest,
  ) {
    return this.passkeyService.verifyReauthentication(
      auth.session.accountId,
      auth.session.id,
      body.flowId,
      body.response,
    );
  }

  @Post('registration')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.CREATED)
  createPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
  ): Promise<PasskeyRegistrationResponse> {
    return this.passkeyService.createPasskeyRegistration(auth.session.accountId, auth.session.id);
  }

  @Post('registration/verify')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.OK)
  verifyPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(passkeyRegistrationRequestSchema)) body: PasskeyRegistrationRequest,
  ): Promise<SuccessResponse> {
    return this.passkeyService.verifyPasskeyRegistration(
      auth.session.accountId,
      auth.session.id,
      body.flowId,
      body.response,
    );
  }

  @Delete(':passkeyId')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  removePasskey(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Param('passkeyId', new ParseUUIDPipe({ version: '7' })) passkeyId: Passkey['id'],
  ): Promise<void> {
    return this.passkeyService.removePasskey(auth.session.accountId, passkeyId);
  }
}
