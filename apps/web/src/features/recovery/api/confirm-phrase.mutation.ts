import { toast } from '@heroui/react';
import {
  type ConfirmRecoveryPhraseRequest,
  type SuccessResponse,
  successResponseSchema,
} from '@repo/shared';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';
import { queryClient } from '@/shared/lib/query-client';

export function useConfirmPhraseMutation() {
  return useProtectedMutation<SuccessResponse, Error, ConfirmRecoveryPhraseRequest>({
    mutationFn: async (values) =>
      api.post('/auth/recovery-phrase/confirm', values, successResponseSchema),

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['auth', 'settings', 'phrases'],
      });

      toast.success('Recovery phrase confirmed.');
    },

    onError: (error) => {
      toast.danger('Phrase saving failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
