import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { accountRecoveryPhrases, accounts, createDatabase } from '@repo/database';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../../audit/index.js';
import { RecoveryPhraseRepository } from './recovery-phrase.repository.js';
import { RecoveryPhraseCrypto } from './recovery-phrase.crypto.js';
import { RecoveryPhraseService } from './recovery-phrase.service.js';

function databaseUrl(): string | undefined {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  try {
    const env = readFileSync(new URL('../../../../../../.env', import.meta.url), 'utf8');
    return env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.replace(/^['"]|['"]$/g, '');
  } catch {
    return undefined;
  }
}

describe('RecoveryPhraseService PostgreSQL integration', () => {
  it.skipIf(!databaseUrl())(
    'replaces a phrase only after confirmation and stores hashes only',
    async () => {
      const url = databaseUrl();
      if (!url) return;
      const connection = createDatabase(url);
      const crypto = new RecoveryPhraseCrypto({ auth: { secret: 'ab'.repeat(32) } } as never);
      const service = new RecoveryPhraseService(
        connection.db,
        crypto,
        new RecoveryPhraseRepository(connection.db),
        new AuditLog(),
      );
      let accountId: string | undefined;

      try {
        const [account] = await connection.db
          .insert(accounts)
          .values({
            username: `recovery_${randomUUID().slice(0, 8)}`,
            email: `${randomUUID()}@example.test`,
          })
          .returning({ id: accounts.id });
        if (!account) throw new Error('Integration account was not inserted');
        accountId = account.id;

        const initial = await service.generate(accountId);
        expect(initial.phrase.split(' ')).toHaveLength(12);
        await expect(service.verify(accountId, initial.phrase)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        await service.confirm(accountId, initial.phrase);
        await service.verify(accountId, initial.phrase);

        const replacement = await service.generate(accountId);
        await service.verify(accountId, initial.phrase);
        await expect(service.confirm(accountId, initial.phrase)).rejects.toBeInstanceOf(
          ConflictException,
        );
        await service.confirm(accountId, replacement.phrase);
        await expect(service.verify(accountId, initial.phrase)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        await service.verify(accountId, replacement.phrase);

        const [stored] = await connection.db
          .select({
            phraseHash: accountRecoveryPhrases.phraseHash,
            pendingPhraseHash: accountRecoveryPhrases.pendingPhraseHash,
          })
          .from(accountRecoveryPhrases)
          .where(eq(accountRecoveryPhrases.accountId, accountId));
        expect(stored?.phraseHash).not.toBe(replacement.phrase);
        expect(stored?.pendingPhraseHash).toBeNull();
      } finally {
        if (accountId) await connection.db.delete(accounts).where(eq(accounts.id, accountId));
        await connection.pool.end();
      }
    },
  );
});
