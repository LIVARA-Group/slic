import type { z } from 'zod';
import { ApiError } from './api-error';

interface ApiRequestOptions extends RequestInit {
  params?: Record<string, string>;
}

async function request(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
  const { params, headers, ...init } = options;

  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');

  const url = new URL(`/api${path}`, window.location.origin);

  if (params) {
    url.search = new URLSearchParams(params).toString();
  }

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: requestHeaders,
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

  return data;
}

function parseResponse<S extends z.ZodType>(data: unknown, schema: S): z.output<S> {
  return schema.parse(data);
}

function jsonHeaders(headers?: HeadersInit): Headers {
  const result = new Headers(headers);

  result.set('Accept', 'application/json');
  result.set('Content-Type', 'application/json');

  return result;
}

export const api = {
  get: (path: string, options?: ApiRequestOptions): Promise<unknown> =>
    request(path, { ...options, method: 'GET' }),

  post: (path: string, body?: unknown, options?: ApiRequestOptions): Promise<unknown> =>
    request(path, {
      ...options,
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: jsonHeaders(options?.headers),
    }),

  patch: (path: string, body?: unknown, options?: ApiRequestOptions): Promise<unknown> =>
    request(path, {
      ...options,
      method: 'PATCH',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: jsonHeaders(options?.headers),
    }),

  put: (path: string, body?: unknown, options?: ApiRequestOptions): Promise<unknown> => {
    const isFormData = body instanceof FormData;

    return request(path, {
      ...options,
      method: 'PUT',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      headers: isFormData ? options?.headers : jsonHeaders(options?.headers),
    });
  },

  delete: (path: string, options?: ApiRequestOptions): Promise<unknown> =>
    request(path, { ...options, method: 'DELETE' }),

  validated: async <S extends z.ZodType>(
    path: string,
    schema: S,
    options?: ApiRequestOptions,
  ): Promise<z.output<S>> => {
    const data = await request(path, options);
    return parseResponse(data, schema);
  },

  postValidated: <S extends z.ZodType>(
    path: string,
    body: unknown,
    schema: S,
    options?: ApiRequestOptions,
  ): Promise<z.output<S>> =>
    request(path, {
      ...options,
      method: 'POST',
      body: JSON.stringify(body),
      headers: jsonHeaders(options?.headers),
    }).then((data) => parseResponse(data, schema)),
};
