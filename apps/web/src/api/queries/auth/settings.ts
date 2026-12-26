import {
  type AccountPasskeysResponse,
  type AccountSessionsResponse,
  type ActiveRecoveryPhrasesResponse,
  accountPasskeysResponseSchema,
  accountSessionsResponseSchema,
  activeRecoveryPhrasesResponseSchema,
} from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';

export const settingsPasskeysQueryOptions = queryOptions({
  queryKey: ['auth', 'settings', 'passkeys'],

  queryFn: async (): Promise<AccountPasskeysResponse | null> => {
    try {
      const res = await api.get('/auth/settings/passkeys', accountPasskeysResponseSchema);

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
      return await api.get('/auth/settings/sessions', accountSessionsResponseSchema);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }

      throw error;
    }
  },

  retry: false,
});

export const settingsPhrasesQueryOptions = queryOptions({
  queryKey: ['auth', 'settings', 'phrases'],

  queryFn: async (): Promise<ActiveRecoveryPhrasesResponse | null> => {
    try {
      return await api.get('/auth/recovery-phrase', activeRecoveryPhrasesResponseSchema);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }

      throw error;
    }
  },

  retry: false,
});
