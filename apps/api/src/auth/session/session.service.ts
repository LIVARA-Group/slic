import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Account, Database, Passkey, Session } from '@repo/database';
import { sessions } from '@repo/database';
import { type AccountSessionsResponse, accountSessionsResponseSchema } from '@repo/shared';
import { and, desc, eq, gt, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { GeoIpService } from '../geoip/geoip.service.js';
import type { CreateSessionResult, SessionMetadata } from './session.types.js';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

@Injectable()
export class SessionService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
    private readonly geoIpService: GeoIpService,
  ) {}

  async getAccountSessions(
    accountId: Account['id'],
    sessionId: Session['id'],
  ): Promise<AccountSessionsResponse> {
    const now = new Date();

    const [items, history] = await Promise.all([
      this.database
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.accountId, accountId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        )
        .orderBy(desc(sessions.createdAt)),

      this.database
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.accountId, accountId),
            or(isNotNull(sessions.revokedAt), lte(sessions.expiresAt, now)),
          ),
        )
        .orderBy(desc(sessions.createdAt)),
    ]);

    return accountSessionsResponseSchema.parse({
      items,
      history,
      currentSession: sessionId,
    });
  }

  /**
   * Creates an authenticated session.
   * Only the SHA-256 hash is persisted.
   */
  async create(
    accountId: Account['id'],
    metadata: SessionMetadata = {},
    passkeyId: Passkey['id'],
  ): Promise<CreateSessionResult> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(token);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

    const ipAddress =
      process.env.NODE_ENV === 'production' ? (metadata.ipAddress ?? null) : '64.249.49.106';

    const [session] = await this.database
      .insert(sessions)
      .values({
        accountId,
        tokenHash,
        type: 'authenticated',
        userAgent: metadata.userAgent ?? null,
        ipAddress: ipAddress,
        passkeyId,
        location: this.geoIpService.lookup(ipAddress),
        expiresAt,
      })
      .returning();

    if (!session) {
      throw new Error('Failed to create session');
    }

    return {
      session,
      token,
    };
  }

  /**
   * Returns an active session by its raw token.
   */
  async validate(token: string): Promise<Session | null> {
    const tokenHash = this.hashToken(token);
    const now = new Date();

    const [session] = await this.database
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
        ),
      )
      .limit(1);

    return session ?? null;
  }

  /**
   * Revokes a session by its raw token.
   */
  async revoke(token: string): Promise<void> {
    const tokenHash = this.hashToken(token);

    await this.database
      .update(sessions)
      .set({
        revokedAt: new Date(),
      })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  /**
   * Revokes an active session by its ID.
   * The session must belong to the specified account.
   */
  async revokeById(accountId: Account['id'], sessionId: Session['id']): Promise<void> {
    await this.database
      .update(sessions)
      .set({
        revokedAt: new Date(),
      })
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.accountId, accountId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      );
  }

  /**
   * Revokes all active sessions belonging to an account.
   */
  async revokeAll(accountId: Account['id']): Promise<void> {
    const now = new Date();

    await this.database
      .update(sessions)
      .set({
        revokedAt: now,
      })
      .where(
        and(
          eq(sessions.accountId, accountId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
        ),
      );
  }

  private hashToken(token: string): Buffer {
    return createHash('sha256').update(token).digest();
  }
}
