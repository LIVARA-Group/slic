import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Database, Session } from '@repo/database';
import { sessions } from '@repo/database';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export interface SessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface CreateSessionResult {
  session: Session;
  token: string;
}

@Injectable()
export class SessionService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) {}

  /**
   * Creates an authenticated session.
   * Only the SHA-256 hash is persisted.
   */
  async create(accountId: string, metadata: SessionMetadata = {}): Promise<CreateSessionResult> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(token);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

    const [session] = await this.database
      .insert(sessions)
      .values({
        accountId,
        tokenHash,
        type: 'authenticated',
        userAgent: metadata.userAgent ?? null,
        ipAddress: metadata.ipAddress ?? null,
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
   * Revokes all active sessions belonging to an account.
   */
  async revokeAll(accountId: string): Promise<void> {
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
