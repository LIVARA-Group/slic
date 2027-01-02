import { toast } from '@heroui/react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';

export function useResendVerificationMutation() {
  return useMutation<void, Error, undefined>({
    mutationFn: async () => {
      await api.post('/auth/email-verification/resend');
    },

    onSuccess: async () => {
      toast.success('Verification email sent successfully.');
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
