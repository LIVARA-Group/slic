import { ForbiddenException, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Same-origin cookie-auth API policy: reject cross-site mutations before controller dispatch. */
@Injectable()
export class BrowserRequestMiddleware implements NestMiddleware {
  use(request: Request, _response: Response, next: NextFunction): void {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      next();
      return;
    }
    if (request.get('sec-fetch-site') === 'cross-site')
      throw new ForbiddenException('Cross-site request rejected');
    const origin = request.get('origin');
    if (!origin) {
      if (request.get('sec-fetch-site') === 'same-origin') {
        next();
        return;
      }
      throw new ForbiddenException('Request origin is required');
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new ForbiddenException('Invalid request origin');
    }
    const allowedOrigins = (process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const sameOrigin =
      parsed.host === request.get('host') && parsed.protocol === `${request.protocol}:`;
    if (!sameOrigin && !allowedOrigins.includes(parsed.origin)) {
      throw new ForbiddenException('Cross-origin request rejected');
    }
    next();
  }
}
