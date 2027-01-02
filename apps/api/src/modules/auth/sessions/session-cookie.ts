import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfig } from '../../../platform/config/app-config.js';
import { clientIp } from '../../../platform/http/client-ip.js';
import type { SessionMetadata } from './session.types.js';

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class SessionCookie {
  constructor(private readonly config: AppConfig) {}

  /** `__Host-` makes the browser refuse the cookie unless it is Secure and host-only. */
  get name(): string {
    return this.config.isProduction ? '__Host-session' : 'session';
  }

  metadata(request: Request): SessionMetadata {
    return {
      userAgent: request.headers['user-agent'],
      ipAddress: clientIp(request, this.config.isProduction),
    };
  }

  set(response: Response, token: string): void {
    response.cookie(this.name, token, { ...this.options(), maxAge: MAX_AGE_MS });
  }

  clear(response: Response): void {
    response.clearCookie(this.name, this.options());
  }

  private options(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.isProduction,
      sameSite: 'lax',
      path: '/',
    };
  }
}
