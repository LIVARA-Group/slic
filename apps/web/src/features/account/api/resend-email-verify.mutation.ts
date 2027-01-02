import { toast } from '@heroui/react';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';

export function useResendEmailVerifyMutation() {
  return useProtectedMutation<void, Error, unknown>({
    mutationFn: async () => {
      await api.post('/auth/email-verification/resend');
    },

    onSuccess: () => {
      toast.success('Verification email sent.', {
        description: 'Check your inbox for the verification link.',
      });
    },

    onError: (error) => {
      toast.danger('Failed to send verification email.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
