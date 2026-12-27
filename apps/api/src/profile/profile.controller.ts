import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import {
  type UpdateEmailRequest,
  type UpdateProfileRequest,
  updateEmailRequestSchema,
  updateProfileRequestSchema,
} from '@repo/shared';
import { RecentAuthenticationGuard } from '../auth/passkey/passkey.guard.js';
import { CurrentAuth } from '../auth/session/session.decorator.js';
import { SessionGuard } from '../auth/session/session.guard.js';
import type { AuthenticatedRequest } from '../auth/session/session.types.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { ProfileService } from './profile.service.js';

@Controller('profile')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Patch()
  update(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: UpdateProfileRequest,
  ) {
    return this.profileService.update(auth.session.accountId, body);
  }

  @Patch('email')
  @UseGuards(RecentAuthenticationGuard)
  updateEmail(
    @CurrentAuth() auth: AuthenticatedRequest['auth'],
    @Body(new ZodValidationPipe(updateEmailRequestSchema)) body: UpdateEmailRequest,
  ) {
    return this.profileService.updateEmail(auth.session.accountId, body);
  }
}
