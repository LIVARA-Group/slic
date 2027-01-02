import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Database, Session } from '@repo/database';
import { type AccountSessionsResponse, accountSessionsResponseSchema } from '@repo/shared';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import { GeoIpService } from '../../../platform/geoip/geoip.service.js';
import { AuditLog } from '../../audit/index.js';
import { SessionRepository } from './session.repository.js';
import type { CreateSessionResult, SessionMetadata } from './session.types.js';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hash = (token: string) => createHash('sha256').update(token).digest();

@Injectable()
export class SessionService {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly sessions: SessionRepository,
    private readonly geoIp: GeoIpService,
    private readonly audit: AuditLog,
  ) {}

  async getAccountSessions(accountId: string, sessionId: string): Promise<AccountSessionsResponse> {
    const [items, history] = await Promise.all([
      this.sessions.listActive(accountId),
      this.sessions.listHistory(accountId),
    ]);
    return accountSessionsResponseSchema.parse({ items, history, currentSession: sessionId });
  }

  /** Only the SHA-256 hash of the token is persisted. */
  async create(
    accountId: string,
    metadata: SessionMetadata,
    passkeyId: string,
  ): Promise<CreateSessionResult> {
    const token = randomBytes(32).toString('base64url');
    const ipAddress = metadata.ipAddress ?? null;
    const session = await this.sessions.insert({
      accountId,
      passkeyId,
      tokenHash: hash(token),
      type: 'authenticated',
      userAgent: metadata.userAgent ?? null,
      ipAddress,
      location: this.geoIp.lookup(ipAddress),
      // The passkey was verified just now.
      reauthenticatedAt: new Date(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });
    return { session, token };
  }

  validate(token: string): Promise<Session | null> {
    return this.sessions.findActiveByTokenHash(hash(token));
  }

  async revoke(token: string): Promise<void> {
    await this.sessions.revoke({ tokenHash: hash(token) });
  }

  async revokeById(accountId: string, sessionId: string): Promise<void> {
    await this.database.transaction(async (tx) => {
      if (await this.sessions.revoke({ accountId, id: sessionId }, tx)) {
        await this.audit.record(tx, { type: 'session_revoked', accountId });
      }
    });
  }

  async revokeAll(accountId: string): Promise<void> {
    await this.database.transaction(async (tx) => {
      await this.sessions.revoke({ accountId }, tx);
      await this.audit.record(tx, { type: 'logout_all', accountId });
    });
  }
}
