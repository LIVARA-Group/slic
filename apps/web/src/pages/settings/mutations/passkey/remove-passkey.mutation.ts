import { toast } from '@heroui/react';
import type { PasskeySchema } from '@repo/shared';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { settingsPasskeysQueryOptions } from '@/api/queries/auth/settings';
import { useAuth } from '@/shared/hooks/useAuth';
import { useProtectedMutation } from '@/shared/hooks/useProtectedMutation';
import { queryClient } from '@/shared/lib/query-client';

export function useRemovePasskeyMutation() {
  const { refreshAuth } = useAuth();

  return useProtectedMutation<unknown, Error, Pick<PasskeySchema, 'id'>>({
    mutationFn: (values) => api.delete(`/auth/passkey/${values.id}`),

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: settingsPasskeysQueryOptions.queryKey,
      });

      await refreshAuth();

      toast.success('The access key has been deleted.', {
        description: 'All sessions associated with this access key will be terminated.',
      });
    },

    onError: (error) => {
      toast.danger('Failed to delete passkey.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
