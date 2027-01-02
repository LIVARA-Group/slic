import { Injectable } from '@nestjs/common';
import { auditEvents } from '@repo/database';
import type { Db } from '../../platform/database/database.types.js';

export type AuditType =
  | 'sign_up'
  | 'sign_in'
  | 'reauth'
  | 'recovery'
  | 'recovery_phrase_confirmed'
  | 'recovery_phrase_deleted'
  | 'passkey_added'
  | 'passkey_renamed'
  | 'passkey_removed'
  | 'session_revoked'
  | 'logout_all'
  | 'email_changed'
  | 'account_reactivated'
  | 'account_deactivated'
  | 'account_deleted'
  | 'data_exported';

export interface AuditEntry {
  type: AuditType;
  accountId: string;
  meta?: { ipAddress?: string; userAgent?: string };
  data?: Record<string, unknown>;
}

@Injectable()
export class AuditLog {
  /** Pass the transaction of the change, so there is no change without its record. */
  async record(db: Db, { type, accountId, meta, data }: AuditEntry): Promise<void> {
    await db.insert(auditEvents).values({
      type,
      accountId,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      metadata: data ?? null,
    });
  }
}
