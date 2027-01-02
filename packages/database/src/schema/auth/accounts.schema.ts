import { sql } from 'drizzle-orm';
import { boolean, pgTable, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';

export const accounts = pgTable(
  'accounts',
  {
    id: uuidv7PrimaryKey(),

    username: varchar('username', { length: 32 }).notNull().unique(),

    displayName: varchar('display_name', { length: 64 }),

    bio: varchar('bio', { length: 500 }),

    imageUrl: varchar('image_url', { length: 2048 }),

    email: varchar('email', { length: 254 }).notNull().unique(),

    emailVerified: boolean('email_verified').notNull().default(false),

    deactivatedAt: timestamp('deactivated_at', { withTimezone: true, mode: 'date' }),

    ...timestamps(),
  },
  (table) => [uniqueIndex('accounts_username_lower_uq').on(sql`lower(${table.username})`)],
);

export type Account = typeof accounts.$inferSelect;
export type CreateAccount = typeof accounts.$inferInsert;
