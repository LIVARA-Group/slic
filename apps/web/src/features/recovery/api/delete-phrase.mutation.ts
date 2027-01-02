import { toast } from '@heroui/react';
import { type SuccessResponse, successResponseSchema } from '@repo/shared';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';
import { queryClient } from '@/shared/lib/query-client';

export function useDeletePhraseMutation() {
  return useProtectedMutation<SuccessResponse, Error, { id: string }>({
    mutationFn: async (values) =>
      api.delete(`/auth/recovery-phrase/${values.id}`, successResponseSchema),

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['auth', 'settings', 'phrases'],
      });

      toast.success('Recovery phrase deleted.');
    },

    onError: (error) => {
      toast.danger('Failed to delete recovery-phrase.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
