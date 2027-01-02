import { isIP } from 'node:net';
import type { Request } from 'express';

/**
 * In production the edge proxy (Railway, or Caddy in compose) overwrites X-Real-IP, so it is
 * the visitor's address. Elsewhere the header is client-controlled and is ignored.
 */
export function clientIp(request: Request, trustRealIp: boolean): string | undefined {
  const header = trustRealIp ? request.headers['x-real-ip'] : undefined;
  const real = typeof header === 'string' ? header.trim() : '';
  return isIP(real) !== 0 ? real : request.ip;
}
