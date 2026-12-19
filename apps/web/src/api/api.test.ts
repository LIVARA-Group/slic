import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { api } from './api';
import { ApiError } from './api-error';

const schema = z.object({ ok: z.boolean() });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  describe('validated', () => {
    it('returns validated data', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ok: true }))),
      );

      await expect(api.validated('/x', schema)).resolves.toEqual({
        ok: true,
      });
    });

    it('throws ApiError on non-2xx response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValue(new Response('no', { status: 503 })),
      );

      await expect(api.validated('/x', schema)).rejects.toBeInstanceOf(ApiError);
    });

    it('rejects payloads that violate the schema', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ok: 'yes' }))),
      );

      await expect(api.validated('/x', schema)).rejects.toThrow(/boolean/);
    });

    it('passes the abort signal to fetch', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify({ ok: true })));

      vi.stubGlobal('fetch', fetchMock);

      const controller = new AbortController();

      await api.validated('/x', schema, {
        signal: controller.signal,
      });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          signal: controller.signal,
          credentials: 'include',
        }),
      );
    });
  });

  describe('post', () => {
    it('sends JSON body', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status: 204 }));

      vi.stubGlobal('fetch', fetchMock);

      await api.post('/x', { username: 'test' });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ username: 'test' }),
        }),
      );
    });
  });
});
