import { index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';
import { accounts } from './accounts.schema.js';
import { sessions } from './sessions.schema.js';

export const authChallengePurposeEnum = pgEnum('auth_challenge_purpose', [
  'registration',
  'authentication',
  'reauthentication',
  'passkey-registration',
  'recovery',
]);

export const authChallenges = pgTable(
  'auth_challenges',
  {
    id: uuidv7PrimaryKey(),

    flowId: uuid('flow_id').notNull().unique(),

    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),

    sessionId: uuid('session_id').references(() => sessions.id, {
      onDelete: 'cascade',
    }),

    challenge: text('challenge').notNull().unique(),

    purpose: authChallengePurposeEnum('purpose').notNull(),

    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),

    consumedAt: timestamp('consumed_at', {
      withTimezone: true,
      mode: 'date',
    }),

    ...timestamps(),
  },
  (table) => [
    index('auth_challenges_account_id_idx').on(table.accountId),

    index('auth_challenges_expires_at_idx').on(table.expiresAt),
  ],
);

export type AuthChallenge = typeof authChallenges.$inferSelect;

export type CreateAuthChallenge = typeof authChallenges.$inferInsert;
