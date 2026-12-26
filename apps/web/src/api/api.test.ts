import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from '@/shared/lib/zod';
import { api } from './api';
import { ApiError } from './api-error';

const schema = z.object({ ok: z.boolean() });

function jsonResponse(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);

  headers.set('Content-Type', 'application/json');

  return new Response(JSON.stringify(data), {
    ...init,
    headers,
  });
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  describe('get', () => {
    it('returns typed data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.get<{ ok: boolean }>('/x')).resolves.toEqual({
        ok: true,
      });
    });

    it('returns validated data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.get('/x', schema)).resolves.toEqual({
        ok: true,
      });
    });

    it('rejects payloads that violate the schema', async () => {
      mockFetch(jsonResponse({ ok: 'yes' }));

      await expect(api.get('/x', schema)).rejects.toThrow(/boolean/);
    });

    it('throws ApiError on non-2xx response', async () => {
      mockFetch(new Response('no', { status: 503 }));

      await expect(api.get('/x', schema)).rejects.toBeInstanceOf(ApiError);
    });

    it('passes request options to fetch', async () => {
      const fetchMock = mockFetch(jsonResponse({ ok: true }));
      const controller = new AbortController();

      await api.get('/x', schema, {
        signal: controller.signal,
        params: { page: 1 },
      });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          signal: controller.signal,
          credentials: 'include',
          method: 'GET',
        }),
      );

      const url = fetchMock.mock.lastCall?.[0];

      if (!(url instanceof URL)) {
        throw new Error('Expected fetch to receive a URL instance');
      }

      expect(url.searchParams.get('page')).toBe('1');
    });
  });

  describe('post', () => {
    it('sends JSON body', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));

      await api.post<void>('/x', { username: 'test' });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ username: 'test' }),
          credentials: 'include',
        }),
      );
    });

    it('returns validated data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.post('/x', {}, schema)).resolves.toEqual({
        ok: true,
      });
    });
  });

  describe('put', () => {
    it('sends JSON body', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));

      await api.put<void>('/x', { username: 'test' });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ username: 'test' }),
        }),
      );
    });

    it('validates response data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.put('/x', {}, schema)).resolves.toEqual({
        ok: true,
      });
    });
  });

  describe('patch', () => {
    it('sends JSON body', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));

      await api.patch<void>('/x', { username: 'test' });

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ username: 'test' }),
        }),
      );
    });

    it('validates response data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.patch('/x', {}, schema)).resolves.toEqual({
        ok: true,
      });
    });
  });

  describe('delete', () => {
    it('sends DELETE request', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));

      await api.delete<void>('/x');

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          method: 'DELETE',
        }),
      );
    });

    it('validates response data', async () => {
      mockFetch(jsonResponse({ ok: true }));

      await expect(api.delete('/x', schema)).resolves.toEqual({
        ok: true,
      });
    });
  });

  describe('request handling', () => {
    it('returns undefined for 204 responses', async () => {
      mockFetch(new Response(null, { status: 204 }));

      await expect(api.get<void>('/x')).resolves.toBeUndefined();
    });

    it('sends FormData without JSON serialization', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));
      const formData = new FormData();

      formData.append('avatar', new Blob(['image']), 'avatar.png');

      await api.post<void>('/x', formData);

      const options = fetchMock.mock.lastCall?.[1];

      expect(options?.body).toBe(formData);
      expect(new Headers(options?.headers).has('Content-Type')).toBe(false);
    });

    it('throws ApiError with response message', async () => {
      mockFetch(jsonResponse({ message: 'Something went wrong' }, { status: 400 }));

      await expect(api.get('/x')).rejects.toMatchObject({
        message: 'Something went wrong',
        status: 400,
      });
    });

    it('uses statusText when error response has no message', async () => {
      mockFetch(
        new Response('no', {
          status: 503,
          statusText: 'Service Unavailable',
        }),
      );

      await expect(api.get('/x')).rejects.toMatchObject({
        message: 'Service Unavailable',
        status: 503,
      });
    });

    it('sets Accept header', async () => {
      const fetchMock = mockFetch(new Response(null, { status: 204 }));

      await api.get<void>('/x');

      const options = fetchMock.mock.lastCall?.[1];
      const headers = new Headers(options?.headers);

      expect(headers.get('Accept')).toBe('application/json');
    });
  });
});
