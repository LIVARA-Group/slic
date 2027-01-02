import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
  type RenamePasskeyRequest,
  renamePasskeyRequestSchema,
  type SuccessResponse,
} from '@repo/shared';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { CurrentAuth } from '../sessions/session.decorator.js';
import type { AuthenticatedRequest } from '../sessions/session.types.js';
import { RecentAuthenticationGuard } from '../reauth/recent-auth.guard.js';
import { PasskeysService } from './passkeys.service.js';
import { ReauthService } from '../reauth/reauth.service.js';

@Controller('auth/passkey')
export class PasskeysController {
  constructor(
    private readonly passkeys: PasskeysService,
    private readonly reauth: ReauthService,
  ) {}

  @Post('reauthentication')
  @HttpCode(HttpStatus.CREATED)
  createReauthentication(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.reauth.start(auth.session.accountId, auth.session.id);
  }

  @Post('reauthentication/verify')
  @HttpCode(HttpStatus.CREATED)
  verifyReauthentication(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(passkeyAuthenticationRequestSchema))
    body: PasskeyAuthenticationRequest,
  ) {
    return this.reauth.finish(auth.session.accountId, auth.session.id, body.flowId, body.response);
  }

  @Post('registration')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.CREATED)
  createPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
  ): Promise<PasskeyRegistrationResponse> {
    return this.passkeys.startAdd(auth.session.accountId, auth.session.id);
  }

  @Post('registration/verify')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.OK)
  verifyPasskeyRegistration(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(passkeyRegistrationRequestSchema)) body: PasskeyRegistrationRequest,
  ): Promise<SuccessResponse> {
    return this.passkeys.finishAdd(
      auth.session.accountId,
      auth.session.id,
      body.flowId,
      body.response,
    );
  }

  @Patch(':passkeyId')
  rename(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Param('passkeyId', new ParseUUIDPipe({ version: '7' })) passkeyId: Passkey['id'],
    @Body(new ZodValidationPipe(renamePasskeyRequestSchema)) body: RenamePasskeyRequest,
  ) {
    return this.passkeys.rename(auth.session.accountId, passkeyId, body.name);
  }

  @Delete(':passkeyId')
  @UseGuards(RecentAuthenticationGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  removePasskey(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Param('passkeyId', new ParseUUIDPipe({ version: '7' })) passkeyId: Passkey['id'],
  ): Promise<void> {
    return this.passkeys.remove(auth.session.accountId, passkeyId);
  }
}
