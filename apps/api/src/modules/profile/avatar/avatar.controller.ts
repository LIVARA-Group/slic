import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  ParseFilePipe,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AvatarService } from './avatar.service.js';
import { validateAvatarUpload } from './avatar-image.validator.js';
import { CurrentAuth, type AuthenticatedContext } from '../../auth/index.js';

@Controller('profile/avatar')
export class AvatarController {
  constructor(private readonly avatarService: AvatarService) {}

  @Put()
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  async upload(
    @CurrentAuth() auth: AuthenticatedContext,
    @UploadedFile(new ParseFilePipe({ fileIsRequired: true })) file: Express.Multer.File,
  ): Promise<{ imageUrl: string }> {
    await validateAvatarUpload(file);
    return this.avatarService.upload(auth.accountId, file.buffer);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentAuth() auth: AuthenticatedContext): Promise<void> {
    await this.avatarService.remove(auth.accountId);
  }
}
