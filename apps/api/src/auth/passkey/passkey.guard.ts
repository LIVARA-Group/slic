import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { type Database, passkeys, sessions } from '@repo/database';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import type { AuthenticatedRequest } from '../session/session.types.js';

const REAUTHENTICATION_TTL_MS = 30 * 60 * 1000; // 30m

@Injectable()
export class RecentAuthenticationGuard implements CanActivate {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { id: sessionId, accountId } = request.auth.session;

    const now = new Date();

    const [result] = await this.database
      .select({
        lastUsedAt: passkeys.lastUsedAt,
      })
      .from(sessions)
      .innerJoin(passkeys, eq(sessions.passkeyId, passkeys.id))
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.accountId, accountId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
          eq(passkeys.accountId, accountId),
        ),
      )
      .limit(1);

    const isRecentlyAuthenticated =
      result?.lastUsedAt !== null &&
      result?.lastUsedAt !== undefined &&
      now.getTime() - result.lastUsedAt.getTime() < REAUTHENTICATION_TTL_MS;

    if (!isRecentlyAuthenticated) {
      throw new ForbiddenException({
        code: 'RECENT_AUTHENTICATION_REQUIRED',
        message: 'Passkey verification required',
      });
    }

    return true;
  }
}
