import { index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { bytea } from '../utils/bytea.js';
import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';
import { accounts } from './accounts.schema.js';

export const recoveryTokens = pgTable(
  'recovery_tokens',
  {
    id: uuidv7PrimaryKey(),

    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),

    tokenHash: bytea('token_hash').notNull().unique(),

    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),

    usedAt: timestamp('used_at', {
      withTimezone: true,
      mode: 'date',
    }),

    ...timestamps(),
  },
  (table) => [index('recovery_tokens_account_id_idx').on(table.accountId)],
);

export type RecoveryToken = typeof recoveryTokens.$inferSelect;

export type CreateRecoveryToken = typeof recoveryTokens.$inferInsert;
