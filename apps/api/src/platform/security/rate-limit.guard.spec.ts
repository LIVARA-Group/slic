import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { RateLimitGuard } from './rate-limit.guard.js';

describe('RateLimitGuard', () => {
  it('counts per handler and rejects request number 31', async () => {
    let count = 0;
    const query = {
      values: () => query,
      onConflictDoUpdate: () => query,
      returning: async () => [{ count: ++count }],
    };
    const database = { insert: () => query, delete: () => ({ where: async () => [] }) };
    const guard = new RateLimitGuard(database as never, new Reflector(), {
      isProduction: false,
    } as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'POST', ip: '127.0.0.1' }),
        getResponse: () => ({ setHeader: () => {} }),
      }),
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
    } as unknown as ExecutionContext;

    for (let i = 0; i < 30; i += 1) await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Too many requests');
  });
});
