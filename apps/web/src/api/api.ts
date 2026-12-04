import type { z } from 'zod';
import { ApiError } from './api-error';

interface ApiRequestOptions extends RequestInit {
  params?: Record<string, string>;
}

async function request<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { params, headers, ...init } = options;

  const url = new URL(`/api${path}`, window.location.origin);

  if (params) {
    url.search = new URLSearchParams(params).toString();
  }

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...headers,
    },
  });

  const data: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'message' in data
        ? data.message
        : response.statusText;

    throw new ApiError(
      Array.isArray(message) ? String(message[0]) : String(message),
      response.status,
      response.statusText,
      data,
    );
  }

  return data as T;
}

function parseResponse<S extends z.ZodType>(data: unknown, schema: S): z.output<S> {
  return schema.parse(data);
}

export const api = {
  get: <T = unknown>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>(path, { ...options, method: 'GET' }),

  post: <T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> =>
    request<T>(path, {
      ...options,
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    }),

  patch: <T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> =>
    request<T>(path, {
      ...options,
      method: 'PATCH',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    }),

  put: <T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> =>
    request<T>(path, {
      ...options,
      method: 'PUT',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    }),

  delete: <T = unknown>(path: string, options?: ApiRequestOptions): Promise<T> =>
    request<T>(path, { ...options, method: 'DELETE' }),

  validated: async <S extends z.ZodType>(
    path: string,
    schema: S,
    options?: ApiRequestOptions,
  ): Promise<z.output<S>> => {
    const data = await request(path, options);
    return parseResponse(data, schema);
  },
};
