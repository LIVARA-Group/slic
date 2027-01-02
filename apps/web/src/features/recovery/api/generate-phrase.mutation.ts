import { toast } from '@heroui/react';
import {
  type GenerateRecoveryPhraseResponse,
  generateRecoveryPhraseResponseSchema,
} from '@repo/shared';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';

export function useGeneratePhraseMutation() {
  return useProtectedMutation<GenerateRecoveryPhraseResponse, Error, undefined>({
    mutationFn: async () =>
      api.post('/auth/recovery-phrase', undefined, generateRecoveryPhraseResponseSchema),

    onError: (error) => {
      toast.danger('Phrase generation failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
