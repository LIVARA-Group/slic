import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { accounts, createDatabase } from '@repo/database';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../audit/index.js';
import { AccountRepository } from '../identity/index.js';
import { SettingsService } from '../settings/index.js';
import { AccountLifecycleService } from './account-lifecycle.service.js';

function configuredDatabaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  try {
    const env = readFileSync(new URL('../../../../../.env', import.meta.url), 'utf8');
    return env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.replace(/^['"]|['"]$/g, '');
  } catch {
    return undefined;
  }
}

const databaseUrl = configuredDatabaseUrl();
describe('SettingsService PostgreSQL integration', () => {
  it.skipIf(!databaseUrl)(
    'persists settings, exports safe fields, deactivates and deletes accounts',
    async () => {
      if (!databaseUrl) return;
      const connection = createDatabase(databaseUrl);
      const service = new SettingsService(connection.db);
      const lifecycle = new AccountLifecycleService(
        connection.db,
        new AccountRepository(connection.db),
        service,
        { delete: async () => {} } as never,
        new AuditLog(),
      );
      let accountId: string | undefined;
      try {
        const [account] = await connection.db
          .insert(accounts)
          .values({
            username: `setting_${randomUUID().slice(0, 8)}`,
            email: `${randomUUID()}@example.test`,
          })
          .returning({ id: accounts.id });
        if (!account) throw new Error('Integration account was not inserted');
        accountId = account.id;
        await service.update(accountId, {
          preferences: { timeZone: 'Europe/Kyiv', dateFormat: 'iso' },
          notifications: { 'sign-in:email': false },
        });
        const saved = await service.get(accountId);
        expect(saved.preferences).toMatchObject({
          timeZone: 'Europe/Kyiv',
          dateFormat: 'iso',
        });
        expect(saved.notifications).toMatchObject({ 'sign-in:email': false });

        const exported = await lifecycle.export(accountId);
        expect(exported.account?.id).toBe(accountId);
        expect(exported).not.toHaveProperty('passkeys.publicKey');
        expect(exported).not.toHaveProperty('sessions.tokenHash');

        await lifecycle.deactivate(accountId);
        const [deactivated] = await connection.db
          .select({ deactivatedAt: accounts.deactivatedAt })
          .from(accounts)
          .where(eq(accounts.id, accountId));
        if (!deactivated) throw new Error('Integration account was not found after deactivation');
        expect(deactivated.deactivatedAt).toBeInstanceOf(Date);
        await lifecycle.delete(accountId);
        accountId = undefined;
        expect(await service.get(account.id)).toMatchObject({
          accountId: account.id,
          preferences: {},
          notifications: {},
        });
      } finally {
        if (accountId) await connection.db.delete(accounts).where(eq(accounts.id, accountId));
        await connection.pool.end();
      }
    },
  );
});
