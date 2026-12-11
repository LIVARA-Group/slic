import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { SessionService } from './session.service.js';
import type { AuthenticatedRequest } from './session.types.js';

export const SESSION_COOKIE_NAME = 'session';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessionService: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const token = request.cookies?.[SESSION_COOKIE_NAME];

    if (typeof token !== 'string' || token.length !== 43) {
      throw new UnauthorizedException('Authentication required');
    }

    const session = await this.sessionService.validate(token);

    if (!session) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    request.auth = {
      accountId: session.accountId,
      session,
    };

    return true;
  }
}
