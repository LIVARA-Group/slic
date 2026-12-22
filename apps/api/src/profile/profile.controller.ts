import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import type { UpdateProfileRequest } from '@repo/shared';
import { CurrentAuth } from '../auth/session/session.decorator.js';
import { SessionGuard } from '../auth/session/session.guard.js';
import type { AuthenticatedRequest } from '../auth/session/session.types.js';
import { ProfileService } from './profile.service.js';

@Controller('profile')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Patch()
  update(@CurrentAuth() auth: AuthenticatedRequest['auth'], @Body() body: UpdateProfileRequest) {
    return this.profileService.update(auth.session.accountId, body);
  }
}
