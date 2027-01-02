import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { timestamps } from '../utils/timestamps.js';
import { uuidv7PrimaryKey } from '../utils/uuid7.js';

export const registrationFlows = pgTable(
  'registration_flows',
  {
    id: uuidv7PrimaryKey(),

    flowId: uuid('flow_id').notNull().unique(),

    userId: uuid('user_id').notNull().unique(),

    username: varchar('username', { length: 32 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),

    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),

    completedAt: timestamp('completed_at', {
      withTimezone: true,
      mode: 'date',
    }),

    ...timestamps(),
  },
  (table) => [index('registration_flows_expires_at_idx').on(table.expiresAt)],
);
