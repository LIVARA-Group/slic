import { jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from '../utils/timestamps.js';
import { accounts } from './accounts.schema.js';

export const accountSettings = pgTable('account_settings', {
  accountId: uuid('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  preferences: jsonb('preferences').$type<Record<string, unknown>>().notNull().default({}),
  notifications: jsonb('notifications').$type<Record<string, boolean>>().notNull().default({}),
  ...timestamps(),
});

export type AccountSettings = typeof accountSettings.$inferSelect;
