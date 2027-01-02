import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ConflictException } from '@nestjs/common';
import { accounts, createDatabase } from '@repo/database';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { AuditLog } from '../audit/index.js';
import { AccountRepository } from '../identity/index.js';
import { ProfileService } from './profile.service.js';

function databaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  try {
    return readFileSync(new URL('../../../../../.env', import.meta.url), 'utf8')
      .match(/^DATABASE_URL=(.*)$/m)?.[1]
      ?.replace(/^['"]|['"]$/g, '');
  } catch {
    return undefined;
  }
}

describe('ProfileService PostgreSQL integration', () => {
  it.skipIf(!databaseUrl())(
    'normalizes and verifies a changed email and reports uniqueness conflicts',
    async () => {
      const url = databaseUrl();
      if (!url) return;
      const connection = createDatabase(url);
      const enqueue = vi.fn<(db: unknown, type: string, payload: object) => Promise<void>>(
        async () => {},
      );
      const service = new ProfileService(
        connection.db,
        new AccountRepository(connection.db),
        { enqueue } as never,
        new AuditLog(),
      );
      const ids: string[] = [];
      try {
        const first = await connection.db
          .insert(accounts)
          .values({
            username: `profile_${randomUUID().slice(0, 8)}`,
            email: `${randomUUID()}@example.test`,
            emailVerified: true,
          })
          .returning({ id: accounts.id, email: accounts.email });
        const second = await connection.db
          .insert(accounts)
          .values({
            username: `profile_${randomUUID().slice(0, 8)}`,
            email: `${randomUUID()}@example.test`,
          })
          .returning({ id: accounts.id, email: accounts.email });
        const firstAccount = first[0];
        const secondAccount = second[0];
        if (!firstAccount || !secondAccount)
          throw new Error('Integration accounts were not inserted');
        ids.push(firstAccount.id, secondAccount.id);

        const newEmail = `${randomUUID()}@example.test`;
        await service.updateEmail(firstAccount.id, { email: `  ${newEmail.toUpperCase()}  ` });
        const [updated] = await connection.db
          .select({ email: accounts.email, emailVerified: accounts.emailVerified })
          .from(accounts)
          .where(eq(accounts.id, firstAccount.id));
        if (!updated) throw new Error('Updated integration account was not found');
        expect(updated.email).toBe(newEmail);
        expect(updated.emailVerified).toBe(false);
        expect(enqueue).toHaveBeenCalledWith(expect.anything(), 'email.verification', {
          accountId: firstAccount.id,
        });

        await expect(
          service.updateEmail(firstAccount.id, { email: secondAccount.email }),
        ).rejects.toBeInstanceOf(ConflictException);
      } finally {
        const firstId = ids[0];
        const secondId = ids[1];
        if (firstId) await connection.db.delete(accounts).where(eq(accounts.id, firstId));
        if (secondId) await connection.db.delete(accounts).where(eq(accounts.id, secondId));
        await connection.pool.end();
      }
    },
  );
});
