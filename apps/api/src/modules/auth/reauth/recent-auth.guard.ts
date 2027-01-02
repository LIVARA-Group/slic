import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { type Database, sessions } from '@repo/database';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { AuthenticatedRequest } from '../sessions/session.types.js';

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
    const threshold = new Date(now.getTime() - REAUTHENTICATION_TTL_MS);

    const [session] = await this.database
      .select({
        reauthenticatedAt: sessions.reauthenticatedAt,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.accountId, accountId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
          gt(sessions.reauthenticatedAt, threshold),
        ),
      )
      .limit(1);

    if (!session) {
      throw new ForbiddenException({
        code: 'RECENT_AUTHENTICATION_REQUIRED',
        message: 'Passkey verification required',
      });
    }

    return true;
  }
}
