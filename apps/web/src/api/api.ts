import type { z } from 'zod';
import { ApiError } from './api-error';

type ApiRequestOptions = Omit<RequestInit, 'body' | 'method'> & {
  params?: Record<string, string | number | boolean | undefined>;
};

function isSchema(value: unknown): value is z.ZodType {
  return (
    typeof value === 'object' &&
    value !== null &&
    'parse' in value &&
    typeof value.parse === 'function'
  );
}

function jsonHeaders(headers?: HeadersInit): Headers {
  const result = new Headers(headers);

  result.set('Accept', 'application/json');

  return result;
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === 'object' && data !== null && 'message' in data) {
    const { message } = data;

    if (Array.isArray(message)) {
      return String(message[0] ?? fallback);
    }

    if (typeof message === 'string') {
      return message;
    }
  }

  return fallback;
}

async function request(
  path: string,
  method: string,
  body?: unknown,
  options: ApiRequestOptions = {},
): Promise<unknown> {
  const { params, headers, ...init } = options;

  const url = new URL(`/api${path}`, window.location.origin);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const isFormData = body instanceof FormData;
  const requestHeaders = jsonHeaders(headers);

  if (body !== undefined && !isFormData) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    method,
    credentials: 'include',
    headers: requestHeaders,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type');

  const data: unknown =
    response.status === 204
      ? undefined
      : contentType?.includes('application/json') || contentType?.includes('+json')
        ? await response.json()
        : await response.text().then((value) => value || undefined);

  if (!response.ok) {
    throw new ApiError(
      getErrorMessage(data, response.statusText),
      response.status,
      response.statusText,
      data,
    );
  }

  return data;
}

async function execute(
  path: string,
  method: string,
  body?: unknown,
  options?: ApiRequestOptions,
  schema?: z.ZodType,
): Promise<unknown> {
  const data = await request(path, method, body, options);

  return schema ? schema.parse(data) : data;
}

// GET

function get<T = unknown>(path: string, options?: ApiRequestOptions): Promise<T>;

function get<S extends z.ZodType>(
  path: string,
  schema: S,
  options?: ApiRequestOptions,
): Promise<z.output<S>>;

function get(
  path: string,
  schemaOrOptions?: z.ZodType | ApiRequestOptions,
  options?: ApiRequestOptions,
): Promise<unknown> {
  const schema = isSchema(schemaOrOptions) ? schemaOrOptions : undefined;
  const requestOptions = isSchema(schemaOrOptions) ? options : schemaOrOptions;

  return execute(path, 'GET', undefined, requestOptions, schema);
}

// POST

function post<T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;

function post<S extends z.ZodType>(
  path: string,
  body: unknown,
  schema: S,
  options?: ApiRequestOptions,
): Promise<z.output<S>>;

function post(
  path: string,
  body?: unknown,
  schemaOrOptions?: z.ZodType | ApiRequestOptions,
  options?: ApiRequestOptions,
): Promise<unknown> {
  const schema = isSchema(schemaOrOptions) ? schemaOrOptions : undefined;
  const requestOptions = isSchema(schemaOrOptions) ? options : schemaOrOptions;

  return execute(path, 'POST', body, requestOptions, schema);
}

// PUT

function put<T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;

function put<S extends z.ZodType>(
  path: string,
  body: unknown,
  schema: S,
  options?: ApiRequestOptions,
): Promise<z.output<S>>;

function put(
  path: string,
  body?: unknown,
  schemaOrOptions?: z.ZodType | ApiRequestOptions,
  options?: ApiRequestOptions,
): Promise<unknown> {
  const schema = isSchema(schemaOrOptions) ? schemaOrOptions : undefined;
  const requestOptions = isSchema(schemaOrOptions) ? options : schemaOrOptions;

  return execute(path, 'PUT', body, requestOptions, schema);
}

// PATCH

function patch<T = unknown>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;

function patch<S extends z.ZodType>(
  path: string,
  body: unknown,
  schema: S,
  options?: ApiRequestOptions,
): Promise<z.output<S>>;

function patch(
  path: string,
  body?: unknown,
  schemaOrOptions?: z.ZodType | ApiRequestOptions,
  options?: ApiRequestOptions,
): Promise<unknown> {
  const schema = isSchema(schemaOrOptions) ? schemaOrOptions : undefined;
  const requestOptions = isSchema(schemaOrOptions) ? options : schemaOrOptions;

  return execute(path, 'PATCH', body, requestOptions, schema);
}

// DELETE

function del<T = unknown>(path: string, options?: ApiRequestOptions): Promise<T>;

function del<S extends z.ZodType>(
  path: string,
  schema: S,
  options?: ApiRequestOptions,
): Promise<z.output<S>>;

function del(
  path: string,
  schemaOrOptions?: z.ZodType | ApiRequestOptions,
  options?: ApiRequestOptions,
): Promise<unknown> {
  const schema = isSchema(schemaOrOptions) ? schemaOrOptions : undefined;
  const requestOptions = isSchema(schemaOrOptions) ? options : schemaOrOptions;

  return execute(path, 'DELETE', undefined, requestOptions, schema);
}

export const api = {
  get,
  post,
  put,
  patch,
  delete: del,
};
