import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { accounts } from './accounts.schema.js';

export const accountRecoveryPhrases = pgTable('account_recovery_phrases', {
  id: uuid('id').defaultRandom().primaryKey(),

  accountId: uuid('account_id')
    .notNull()
    .unique()
    .references(() => accounts.id, { onDelete: 'cascade' }),

  // HMAC-SHA256 digest, never the plaintext phrase.
  phraseHash: varchar('phrase_hash', { length: 64 }).notNull(),

  // A replacement remains pending until the user confirms it, preserving the active phrase.
  pendingPhraseHash: varchar('pending_phrase_hash', { length: 64 }),

  // Null until the user confirms the generated phrase.
  confirmedAt: timestamp('confirmed_at', {
    withTimezone: true,
    mode: 'date',
  }),

  // Recovery credentials are single-use.
  usedAt: timestamp('used_at', {
    withTimezone: true,
    mode: 'date',
  }),

  createdAt: timestamp('created_at', {
    withTimezone: true,
    mode: 'date',
  })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
    mode: 'date',
  })
    .notNull()
    .defaultNow(),
});

export type RecoveryPhrase = typeof accountRecoveryPhrases.$inferSelect;
export type CreateRecoveryPhrase = typeof accountRecoveryPhrases.$inferInsert;
