import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { clientIp } from './client-ip.js';

const request = (headers: Record<string, string>) =>
  ({ headers, ip: '100.64.0.17' }) as unknown as Request;

describe('clientIp', () => {
  it('uses a public X-Real-IP', () => {
    expect(clientIp(request({ 'x-real-ip': '203.0.113.5' }), true)).toBe('203.0.113.5');
  });

  it('looks past a proxy that replaced X-Real-IP with its internal address', () => {
    const headers = {
      'x-real-ip': '100.64.0.17',
      'x-forwarded-for': '203.0.113.5, 100.64.0.17',
    };
    expect(clientIp(request(headers), true)).toBe('203.0.113.5');
  });

  it('takes the rightmost public address, so a forged entry on the left is ignored', () => {
    const headers = { 'x-forwarded-for': '198.51.100.99, 203.0.113.5, 10.0.0.2' };
    expect(clientIp(request(headers), true)).toBe('203.0.113.5');
  });

  it('handles IPv6', () => {
    const headers = { 'x-real-ip': 'fd12::10', 'x-forwarded-for': '2001:db8::7, fd12::10' };
    expect(clientIp(request(headers), true)).toBe('2001:db8::7');
  });

  it('ignores the headers when no trusted proxy is in front', () => {
    expect(clientIp(request({ 'x-real-ip': '203.0.113.5' }), false)).toBe('100.64.0.17');
  });
});
