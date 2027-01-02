import { BadRequestException } from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function validateAvatarUpload(file: Express.Multer.File): Promise<void> {
  if (!file || file.size === 0 || file.size > MAX_FILE_SIZE) {
    throw new BadRequestException('Avatar must be a non-empty image no larger than 5 MiB');
  }

  const detected = await fileTypeFromBuffer(file.buffer);
  if (!detected || !ALLOWED_TYPES.has(detected.mime)) {
    throw new BadRequestException('Avatar must be JPEG, PNG, or WebP');
  }
}
