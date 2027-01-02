import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import {
  type UpdateEmailRequest,
  type UpdateProfileRequest,
  updateEmailRequestSchema,
  updateProfileRequestSchema,
} from '@repo/shared';
import { ZodValidationPipe } from '../../platform/http/zod-validation.pipe.js';
import { ProfileService } from './profile.service.js';
import {
  RecentAuthenticationGuard,
  CurrentAuth,
  type AuthenticatedContext,
} from '../auth/index.js';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Patch()
  update(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: UpdateProfileRequest,
  ) {
    return this.profileService.update(auth.accountId, body);
  }

  @Patch('email')
  @UseGuards(RecentAuthenticationGuard)
  updateEmail(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateEmailRequestSchema)) body: UpdateEmailRequest,
  ) {
    return this.profileService.updateEmail(auth.accountId, body);
  }
}
