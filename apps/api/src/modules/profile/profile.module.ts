import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { AvatarController } from './avatar/avatar.controller.js';
import { AvatarService } from './avatar/avatar.service.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ProfileController, AvatarController],
  providers: [AvatarService, ProfileService],
})
export class ProfileModule {}
