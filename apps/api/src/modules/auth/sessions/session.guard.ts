import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from '../../../platform/http/public.decorator.js';
import { SessionCookie } from './session-cookie.js';

import { SessionService } from './session.service.js';
import type { AuthenticatedRequest } from './session.types.js';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly sessionService: SessionService,
    private readonly reflector: Reflector,
    private readonly cookie: SessionCookie,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const token = request.cookies?.[this.cookie.name];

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
