import {
  type AccountPasskeysResponse,
  type AccountSessionsResponse,
  accountPasskeysResponseSchema,
  accountSessionsResponseSchema,
} from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';

export const settingsPasskeysQueryOptions = queryOptions({
  queryKey: ['auth', 'settings', 'passkeys'],

  queryFn: async (): Promise<AccountPasskeysResponse | null> => {
    try {
      const res = await api.validated('/auth/settings/passkeys', accountPasskeysResponseSchema);

      return res;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }

      throw error;
    }
  },

  retry: false,
});

export const settingsSessionsQueryOptions = queryOptions({
  queryKey: ['auth', 'settings', 'sessions'],

  queryFn: async (): Promise<AccountSessionsResponse | null> => {
    try {
      return await api.validated('/auth/settings/sessions', accountSessionsResponseSchema);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }

      throw error;
    }
  },

  retry: false,
});
