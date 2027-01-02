import { BlockList, isIP } from 'node:net';
import type { Request } from 'express';

/** Addresses of proxies and internal networks. Railway uses 100.64.0.0/10. */
const internal = new BlockList();
for (const [network, prefix] of [
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
] as const) {
  internal.addSubnet(network, prefix, 'ipv4');
}
internal.addAddress('::1', 'ipv6');
internal.addSubnet('fc00::', 7, 'ipv6');
internal.addSubnet('fe80::', 10, 'ipv6');

function isPublic(ip: string): boolean {
  const version = isIP(ip);
  return version !== 0 && !internal.check(ip, version === 4 ? 'ipv4' : 'ipv6');
}

function header(request: Request, name: string): string {
  const value = request.headers[name];
  return typeof value === 'string' ? value : '';
}

/**
 * The visitor's address. In production the edge (Railway, or Caddy in compose) overwrites
 * the forwarding headers, but a proxy behind it may replace X-Real-IP with an internal
 * address. Proxies append to X-Forwarded-For, so its rightmost public entry is used then:
 * anything a client could forge would be further to the left.
 * Outside production the headers are client-controlled and are ignored.
 */
export function clientIp(request: Request, trustProxy: boolean): string | undefined {
  if (!trustProxy) return request.ip;

  const real = header(request, 'x-real-ip').trim();
  if (isPublic(real)) return real;

  const forwarded = header(request, 'x-forwarded-for')
    .split(',')
    .map((entry) => entry.trim())
    .findLast(isPublic);
  return forwarded ?? (isIP(real) !== 0 ? real : request.ip);
}
