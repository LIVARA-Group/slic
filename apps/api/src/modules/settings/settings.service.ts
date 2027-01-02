import { Inject, Injectable } from '@nestjs/common';
import { accountSettings, type Database } from '@repo/database';
import type { UpdateSettingsRequest } from '@repo/shared';
import { eq, sql } from 'drizzle-orm';
import { DRIZZLE } from '../../platform/database/database.constants.js';

@Injectable()
export class SettingsService {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async get(accountId: string) {
    const [settings] = await this.database
      .select()
      .from(accountSettings)
      .where(eq(accountSettings.accountId, accountId))
      .limit(1);
    return (
      settings ?? {
        accountId,
        preferences: {},
        notifications: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );
  }

  /** Merges keys, so two tabs changing different settings do not overwrite each other. */
  async update(accountId: string, body: UpdateSettingsRequest) {
    const preferences = body.preferences ?? {};
    const notifications = body.notifications ?? {};
    const [saved] = await this.database
      .insert(accountSettings)
      .values({ accountId, preferences, notifications })
      .onConflictDoUpdate({
        target: accountSettings.accountId,
        set: {
          preferences: sql`${accountSettings.preferences} || ${JSON.stringify(preferences)}::jsonb`,
          notifications: sql`${accountSettings.notifications} || ${JSON.stringify(notifications)}::jsonb`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  }
}
