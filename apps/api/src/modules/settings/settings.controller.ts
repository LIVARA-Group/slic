import { Body, Controller, Get, Put } from '@nestjs/common';
import { type UpdateSettingsRequest, updateSettingsRequestSchema } from '@repo/shared';
import { ZodValidationPipe } from '../../platform/http/zod-validation.pipe.js';
import { type AuthenticatedContext, CurrentAuth } from '../auth/index.js';
import { SettingsService } from './settings.service.js';

@Controller('auth/settings/preferences')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get(@CurrentAuth() auth: AuthenticatedContext) {
    return this.settings.get(auth.accountId);
  }

  @Put()
  update(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateSettingsRequestSchema)) body: UpdateSettingsRequest,
  ) {
    return this.settings.update(auth.accountId, body);
  }
}
