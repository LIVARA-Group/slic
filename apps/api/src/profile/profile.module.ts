import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { AvatarController } from './avatar/avatar.controller.js';
import { AvatarService } from './avatar/avatar.service.js';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [AvatarController],
  providers: [AvatarService],
})
export class ProfileModule {}
