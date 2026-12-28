import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  type Account,
  accountRecoveryPhrases,
  accountSettings,
  accounts,
  type Database,
  passkeys,
  sessions,
} from '@repo/database';
import type { UpdateSettingsRequest } from '@repo/shared';
import { eq, sql } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { StorageService } from '../../storage/storage.service.js';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly storage: StorageService,
  ) {}

  async get(accountId: Account['id']) {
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

  async update(accountId: Account['id'], body: UpdateSettingsRequest) {
    const incoming = body.preferences ?? {};
    const serializedPreferences = JSON.stringify(incoming);
    const preferencesMerge = sql`${accountSettings.preferences} || ${serializedPreferences}::jsonb`;
    const [saved] = await this.database
      .insert(accountSettings)
      .values({
        accountId,
        preferences: incoming,
        notifications: body.notifications ?? {},
      })
      .onConflictDoUpdate({
        target: accountSettings.accountId,
        set: {
          preferences: preferencesMerge,
          notifications: sql`${accountSettings.notifications} || ${JSON.stringify(body.notifications ?? {})}::jsonb`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  }

  async exportAccount(accountId: Account['id']) {
    const [account, credentials, devices, recovery, settings] = await Promise.all([
      this.database
        .select({
          id: accounts.id,
          username: accounts.username,
          email: accounts.email,
          emailVerified: accounts.emailVerified,
          displayName: accounts.displayName,
          bio: accounts.bio,
          imageUrl: accounts.imageUrl,
          createdAt: accounts.createdAt,
          updatedAt: accounts.updatedAt,
        })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .limit(1),
      this.database
        .select({
          id: passkeys.id,
          name: passkeys.name,
          transports: passkeys.transports,
          deviceType: passkeys.deviceType,
          backedUp: passkeys.backedUp,
          lastUsedAt: passkeys.lastUsedAt,
          createdAt: passkeys.createdAt,
        })
        .from(passkeys)
        .where(eq(passkeys.accountId, accountId)),
      this.database
        .select({
          id: sessions.id,
          userAgent: sessions.userAgent,
          ipAddress: sessions.ipAddress,
          location: sessions.location,
          createdAt: sessions.createdAt,
          expiresAt: sessions.expiresAt,
          revokedAt: sessions.revokedAt,
        })
        .from(sessions)
        .where(eq(sessions.accountId, accountId)),
      this.database
        .select({
          confirmedAt: accountRecoveryPhrases.confirmedAt,
          usedAt: accountRecoveryPhrases.usedAt,
          createdAt: accountRecoveryPhrases.createdAt,
        })
        .from(accountRecoveryPhrases)
        .where(eq(accountRecoveryPhrases.accountId, accountId)),
      this.get(accountId),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      account: account[0] ?? null,
      passkeys: credentials,
      sessions: devices,
      recoveryPhrases: recovery,
      settings: { preferences: settings.preferences, notifications: settings.notifications },
    };
  }

  async deleteAccount(accountId: Account['id']): Promise<void> {
    const [account] = await this.database
      .select({ imageUrl: accounts.imageUrl })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);
    if (!account) return;
    await this.database.delete(accounts).where(eq(accounts.id, accountId));
    if (account.imageUrl) {
      try {
        await this.storage.delete(account.imageUrl);
      } catch (error) {
        this.logger.error(
          `Account ${accountId} deleted but avatar cleanup failed: ${String(error)}`,
        );
      }
    }
  }

  async deactivateAccount(accountId: Account['id']): Promise<void> {
    const now = new Date();
    await this.database.transaction(async (tx) => {
      await tx.update(accounts).set({ deactivatedAt: now }).where(eq(accounts.id, accountId));
      await tx.update(sessions).set({ revokedAt: now }).where(eq(sessions.accountId, accountId));
    });
  }
}
