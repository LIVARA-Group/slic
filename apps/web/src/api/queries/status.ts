import { statusResponseSchema } from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/api/api';

export const statusQuery = queryOptions({
  queryKey: ['status'],
  queryFn: ({ signal }) => api.validated('/v1/status', statusResponseSchema, { signal }),
  refetchInterval: 15_000,
  refetchIntervalInBackground: true,
  retry: false,
});
