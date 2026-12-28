import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { BrowserRequestMiddleware } from './browser-request.middleware.js';

function request(headers: Record<string, string> = {}) {
  return {
    method: 'POST',
    protocol: 'http',
    get: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request;
}

describe('BrowserRequestMiddleware', () => {
  it('allows a same-origin mutation', () => {
    let called = false;
    const next: NextFunction = (_error?: unknown) => {
      called = true;
    };
    new BrowserRequestMiddleware().use(
      request({ host: 'localhost:3000', origin: 'http://localhost:3000' }),
      {} as unknown as Response,
      next,
    );
    expect(called).toBe(true);
  });

  it('rejects cross-site fetch metadata', () => {
    const next: NextFunction = (_error?: unknown) => {};
    expect(() =>
      new BrowserRequestMiddleware().use(
        request({ 'sec-fetch-site': 'cross-site' }),
        {} as unknown as Response,
        next,
      ),
    ).toThrow('Cross-site request rejected');
  });

  it('rejects a foreign origin', () => {
    const next: NextFunction = (_error?: unknown) => {};
    expect(() =>
      new BrowserRequestMiddleware().use(
        request({ host: 'localhost:3000', origin: 'https://attacker.test' }),
        {} as unknown as Response,
        next,
      ),
    ).toThrow('Cross-origin request rejected');
  });

  it('rejects mutations without origin or same-origin fetch metadata', () => {
    const next: NextFunction = (_error?: unknown) => {};
    expect(() =>
      new BrowserRequestMiddleware().use(request(), {} as unknown as Response, next),
    ).toThrow('Request origin is required');
  });

  it('allows same-origin fetch metadata when Origin is omitted', () => {
    let called = false;
    const next: NextFunction = (_error?: unknown) => {
      called = true;
    };
    new BrowserRequestMiddleware().use(
      request({ 'sec-fetch-site': 'same-origin' }),
      {} as unknown as Response,
      next,
    );
    expect(called).toBe(true);
  });
});
