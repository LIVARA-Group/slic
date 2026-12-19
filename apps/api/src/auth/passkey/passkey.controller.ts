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
import type {
  PasskeyRegistrationRequest,
  PasskeyRegistrationResponse,
  SuccessResponse,
} from '@repo/shared';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
// import { RecentAuthenticationGuard } from './passkey.guard.js';
import { PasskeyService } from './passkey.service.js';

@Controller('auth/passkey')
@UseGuards(SessionGuard)
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  @Post('registration')
  @HttpCode(HttpStatus.CREATED)
  createPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
  ): Promise<PasskeyRegistrationResponse> {
    return this.passkeyService.createPasskeyRegistration(auth.session.accountId, auth.session.id);
  }

  @Post('registration/verify')
  @HttpCode(HttpStatus.OK)
  verifyPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body() body: PasskeyRegistrationRequest,
  ): Promise<SuccessResponse> {
    return this.passkeyService.verifyPasskeyRegistration(
      auth.session.accountId,
      auth.session.id,
      body.flowId,
      body.response,
    );
  }

  @Delete(':passkeyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removePasskey(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Param('passkeyId', ParseUUIDPipe) passkeyId: Passkey['id'],
  ): Promise<void> {
    return this.passkeyService.removePasskey(auth.session.accountId, passkeyId);
  }
}
