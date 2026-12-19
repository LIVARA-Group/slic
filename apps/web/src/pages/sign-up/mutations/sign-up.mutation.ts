import { toast } from '@heroui/react';
import {
  type PasskeyRegistrationRequest,
  passkeyRegistrationResponseSchema,
  type SignUpAccountRequest,
  successResponseSchema,
} from '@repo/shared';
import { startRegistration } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useAuth } from '@/shared/hooks/useAuth';
import { queryClient } from '@/shared/lib/query-client';

export function useSignUpMutation() {
  const { refreshAuth } = useAuth();
  const router = useRouter();

  return useMutation<void, Error, SignUpAccountRequest>({
    mutationFn: async (values) => {
      const registration = await api.postValidated(
        '/auth/sign-up',
        values,
        passkeyRegistrationResponseSchema,
      );

      const response = await startRegistration({
        optionsJSON: registration.options,
      });

      const verification: PasskeyRegistrationRequest = {
        flowId: registration.flowId,
        response,
      };

      await api.postValidated('/auth/sign-up/verify', verification, successResponseSchema);

      await queryClient.invalidateQueries();
    },

    onSuccess: async () => {
      await refreshAuth();

      await router.invalidate();

      toast.success('Passkey registered successfully.');
    },

    onError: (error) => {
      toast.danger('Registration failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
