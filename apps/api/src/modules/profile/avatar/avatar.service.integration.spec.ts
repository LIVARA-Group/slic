import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { accounts, createDatabase } from '@repo/database';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { AvatarService } from './avatar.service.js';

function databaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  try {
    return readFileSync(new URL('../../../../../../.env', import.meta.url), 'utf8')
      .match(/^DATABASE_URL=(.*)$/m)?.[1]
      ?.replace(/^['"]|['"]$/g, '');
  } catch {
    return undefined;
  }
}

describe('AvatarService PostgreSQL integration', () => {
  it.skipIf(!databaseUrl())('clears the account image and deletes the storage object', async () => {
    const url = databaseUrl();
    if (!url) return;
    const connection = createDatabase(url);
    const key = `avatars/test/${randomUUID()}.webp`;
    const storage = {
      delete: vi.fn<() => Promise<void>>(async () => {}),
      put: vi.fn<() => Promise<void>>(async () => {}),
      getPublicUrl: vi.fn<(key: string) => string>(() => key),
    };
    const service = new AvatarService(connection.db, storage as never);
    let accountId: string | undefined;
    try {
      const [account] = await connection.db
        .insert(accounts)
        .values({
          username: `avatar_${randomUUID().slice(0, 8)}`,
          email: `${randomUUID()}@example.test`,
          imageUrl: key,
        })
        .returning({ id: accounts.id });
      if (!account) throw new Error('Integration account was not inserted');
      accountId = account.id;

      await service.remove(account.id);
      const [updated] = await connection.db
        .select({ imageUrl: accounts.imageUrl })
        .from(accounts)
        .where(eq(accounts.id, account.id));
      expect(updated?.imageUrl).toBeNull();
      expect(storage.delete).toHaveBeenCalledWith(key);
    } finally {
      if (accountId) await connection.db.delete(accounts).where(eq(accounts.id, accountId));
      await connection.pool.end();
    }
  });
});
