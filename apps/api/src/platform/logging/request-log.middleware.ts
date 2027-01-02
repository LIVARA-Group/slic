import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** One line per request. Long path segments are tokens and are never written out. */
@Injectable()
export class RequestLogMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = randomUUID();
    const startedAt = Date.now();
    response.setHeader('X-Request-Id', requestId);
    response.on('finish', () => {
      const path = (request.originalUrl.split('?')[0] ?? '').replace(/[^/]{40,}/g, ':redacted');
      this.logger.log(
        `${request.method} ${path} ${response.statusCode} ${Date.now() - startedAt}ms ${requestId}`,
      );
    });
    next();
  }
}
