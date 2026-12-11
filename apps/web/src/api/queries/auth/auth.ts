import { type AuthWhoamiResponse, authWhoamiResponseSchema } from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';

export const authWhoamiQueryOptions = queryOptions({
  queryKey: ['auth', 'whoami'],

  queryFn: async (): Promise<AuthWhoamiResponse | null> => {
    try {
      return await api.validated('/auth', authWhoamiResponseSchema);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }

      throw error;
    }
  },

  retry: false,
});
