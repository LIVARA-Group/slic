import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  accountRecoveryPhrases,
  accounts,
  auditEvents,
  type Database,
  passkeys,
  sessions,
} from '@repo/database';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../../platform/database/database.constants.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { AuditLog } from '../audit/index.js';
import { AccountRepository } from '../identity/index.js';
import { SettingsService } from '../settings/index.js';

/** Export, deactivation and deletion: the operations that concern the account as a whole. */
@Injectable()
export class AccountLifecycleService {
  private readonly logger = new Logger(AccountLifecycleService.name);

  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly accounts: AccountRepository,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly audit: AuditLog,
  ) {}

  async export(accountId: string) {
    const db = this.database;
    const [account, credentials, devices, recovery, settings, events] = await Promise.all([
      db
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
      db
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
      db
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
      db
        .select({
          confirmedAt: accountRecoveryPhrases.confirmedAt,
          usedAt: accountRecoveryPhrases.usedAt,
          createdAt: accountRecoveryPhrases.createdAt,
        })
        .from(accountRecoveryPhrases)
        .where(eq(accountRecoveryPhrases.accountId, accountId)),
      this.settings.get(accountId),
      db
        .select({
          type: auditEvents.type,
          ipAddress: auditEvents.ipAddress,
          userAgent: auditEvents.userAgent,
          createdAt: auditEvents.createdAt,
        })
        .from(auditEvents)
        .where(eq(auditEvents.accountId, accountId)),
    ]);
    await this.audit.record(db, { type: 'data_exported', accountId });
    return {
      exportedAt: new Date().toISOString(),
      account: account[0] ?? null,
      passkeys: credentials,
      sessions: devices,
      recoveryPhrases: recovery,
      settings: { preferences: settings.preferences, notifications: settings.notifications },
      securityEvents: events,
    };
  }

  async delete(accountId: string): Promise<void> {
    const account = await this.accounts.findById(accountId);
    if (!account) return;
    await this.database.transaction(async (tx) => {
      // Recorded first: the foreign key then detaches the event from the deleted account.
      await this.audit.record(tx, { type: 'account_deleted', accountId });
      await this.accounts.delete(tx, accountId);
    });
    if (!account.imageUrl) return;
    try {
      await this.storage.delete(account.imageUrl);
    } catch (error) {
      this.logger.error(`Account ${accountId} deleted, avatar cleanup failed: ${String(error)}`);
    }
  }

  async deactivate(accountId: string): Promise<void> {
    const now = new Date();
    await this.database.transaction(async (tx) => {
      await this.accounts.update(tx, accountId, { deactivatedAt: now });
      await tx.update(sessions).set({ revokedAt: now }).where(eq(sessions.accountId, accountId));
      await this.audit.record(tx, { type: 'account_deactivated', accountId });
    });
  }
}
