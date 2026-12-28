import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { RateLimitMiddleware } from './rate-limit.middleware.js';

describe('RateLimitMiddleware', () => {
  it('limits mutating requests using the shared database counter', async () => {
    let count = 0;
    const returning = vi.fn<() => Promise<{ count: number }[]>>(async () => [{ count: ++count }]);
    const query = {
      values: () => query,
      onConflictDoUpdate: () => query,
      returning,
    };
    const database = {
      insert: () => query,
      delete: () => ({ where: async () => [] }),
    };
    const middleware = new RateLimitMiddleware(database as never);
    const req = {
      method: 'POST',
      ip: '127.0.0.1',
      path: '/auth/settings/preferences',
    } as unknown as Request;
    const headers = new Map<string, string>();
    const res = {
      setHeader: (key: string, value: string) => headers.set(key, value),
    } as unknown as Response;
    const next: NextFunction = (_error?: unknown) => {};

    for (let i = 0; i < 30; i += 1) await middleware.use(req, res, next);
    await expect(middleware.use(req, res, next)).rejects.toThrow('Too many requests');
    expect(headers.get('RateLimit-Remaining')).toBe('0');
  });
});
