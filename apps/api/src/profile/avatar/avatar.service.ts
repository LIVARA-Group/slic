import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { type Account, accounts, type Database } from '@repo/database';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { StorageService } from '../../storage/storage.service.js';
import { processAvatarImage } from './avatar-image.processor.js';

@Injectable()
export class AvatarService {
  private readonly logger = new Logger(AvatarService.name);

  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly storage: StorageService,
  ) {}

  async upload(accountId: Account['id'], source: Buffer): Promise<{ imageUrl: string }> {
    const body = await processAvatarImage(source);
    const key = `avatars/${accountId}/${randomUUID()}.webp`;
    const [account] = await this.database
      .select({ imageUrl: accounts.imageUrl })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);
    if (!account) throw new BadRequestException('Account not found');

    await this.storage.put({ key, body, contentType: 'image/webp' });
    try {
      await this.database.update(accounts).set({ imageUrl: key }).where(eq(accounts.id, accountId));
    } catch (error) {
      try {
        await this.storage.delete(key);
      } catch (cleanupError) {
        this.logger.error(`Failed to clean up avatar ${key}: ${String(cleanupError)}`);
      }
      throw error;
    }

    if (account.imageUrl) {
      try {
        await this.storage.delete(account.imageUrl);
      } catch (error) {
        this.logger.error(`Failed to delete replaced avatar ${account.imageUrl}: ${String(error)}`);
      }
    }

    return { imageUrl: this.storage.getPublicUrl(key) };
  }

  //   async remove(accountId: Account['id']): Promise<void> {
  //     const [account] = await this.database
  //       .select({ imageUrl: accounts.imageUrl })
  //       .from(accounts)
  //       .where(eq(accounts.id, accountId))
  //       .limit(1);
  //     if (!account) throw new BadRequestException('Account not found');
  //     if (!account.imageUrl) return;
  //
  //     await this.database.update(accounts).set({ imageUrl: null }).where(eq(accounts.id, accountId));
  //     try {
  //       await this.storage.delete(account.imageUrl);
  //     } catch (error) {
  //       this.logger.error(`Failed to delete avatar ${account.imageUrl}: ${String(error)}`);
  //     }
  //   }
}
