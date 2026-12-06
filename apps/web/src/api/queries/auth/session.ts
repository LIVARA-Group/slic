import { type SessionResponse, sessionResponseSchema } from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '../../api';
import { ApiError } from '../../api-error';

export const sessionQueryOptions = queryOptions({
  queryKey: ['auth', 'session'],

  queryFn: async (): Promise<SessionResponse | null> => {
    try {
      const res = await api.validated('/auth/session', sessionResponseSchema);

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
