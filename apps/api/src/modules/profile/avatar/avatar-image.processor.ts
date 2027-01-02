import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

const MAX_PIXELS = 16_000_000;

export async function processAvatarImage(input: Buffer): Promise<Buffer> {
  try {
    const image = sharp(input, { animated: false, limitInputPixels: MAX_PIXELS });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_PIXELS) {
      throw new BadRequestException('Avatar dimensions are too large');
    }

    return await image
      .rotate()
      .resize(512, 512, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('The uploaded file is not a valid image');
  }
}
