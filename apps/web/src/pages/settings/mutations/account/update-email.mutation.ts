import { toast } from '@heroui/react';
import { successResponseSchema, type UpdateEmailRequest } from '@repo/shared';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { authWhoamiQueryOptions } from '@/api/queries/auth/auth';
import { useProtectedMutation } from '@/shared/hooks/useProtectedMutation';
import { queryClient } from '@/shared/lib/query-client';

export function useUpdateEmailMutation() {
  return useProtectedMutation<void, Error, UpdateEmailRequest>({
    mutationFn: async (values) => {
      await api.patch('/profile/email', values, successResponseSchema);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: authWhoamiQueryOptions.queryKey,
      });

      toast.success('Email update successful.');
    },

    onError: (error) => {
      toast.danger('Failed to update email.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
