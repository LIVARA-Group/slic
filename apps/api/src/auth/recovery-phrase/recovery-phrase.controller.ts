import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { RecoveryPhrase } from '@repo/database';
import {
  type ConfirmRecoveryPhraseRequest,
  confirmRecoveryPhraseRequestSchema,
} from '@repo/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RecentAuthenticationGuard } from '../passkey/passkey.guard.js';
import { CurrentAuth } from '../session/session.decorator.js';
import { SessionGuard } from '../session/session.guard.js';
import type { AuthenticatedRequest } from '../session/session.types.js';
import { RecoveryPhraseService } from './recovery-phrase.service.js';

@Controller('auth/recovery-phrase')
@UseGuards(SessionGuard)
export class RecoveryPhraseController {
  constructor(private readonly recoveryPhraseService: RecoveryPhraseService) {}

  @Get()
  get(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.recoveryPhraseService.get(auth.session.accountId);
  }

  @Delete(':phraseId')
  @UseGuards(RecentAuthenticationGuard)
  delete(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Param('phraseId', new ParseUUIDPipe({ version: '7' })) phraseId: RecoveryPhrase['id'],
  ) {
    return this.recoveryPhraseService.delete(auth.session.accountId, phraseId);
  }

  @Post()
  @UseGuards(RecentAuthenticationGuard)
  generate(@CurrentAuth() auth: AuthenticatedRequest['auth']) {
    return this.recoveryPhraseService.generate(auth.session.accountId);
  }

  @Post('confirm')
  @UseGuards(RecentAuthenticationGuard)
  confirm(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(confirmRecoveryPhraseRequestSchema))
    body: ConfirmRecoveryPhraseRequest,
  ) {
    return this.recoveryPhraseService.confirm(auth.session.accountId, body.phrase);
  }
}
