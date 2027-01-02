import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { type Account, accounts, type Database } from '@repo/database';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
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
    await this.storage.put({ key, body, contentType: 'image/webp' });
    let previous: string | null;
    try {
      previous = await this.swapImage(accountId, key);
    } catch (error) {
      await this.discard(key);
      throw error;
    }
    if (previous) await this.discard(previous);

    return { imageUrl: this.storage.getPublicUrl(key) };
  }

  async remove(accountId: Account['id']): Promise<void> {
    const previous = await this.swapImage(accountId, null);
    if (previous) await this.discard(previous);
  }

  /** The row lock makes concurrent uploads queue up, so no replaced file is forgotten. */
  private swapImage(accountId: string, imageUrl: string | null): Promise<string | null> {
    return this.database.transaction(async (tx) => {
      const [account] = await tx
        .select({ imageUrl: accounts.imageUrl })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .for('update');
      if (!account) throw new BadRequestException('Account not found');
      await tx.update(accounts).set({ imageUrl }).where(eq(accounts.id, accountId));
      return account.imageUrl;
    });
  }

  private async discard(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.error(`Storage cleanup failed for ${key}: ${String(error)}`);
    }
  }
}
