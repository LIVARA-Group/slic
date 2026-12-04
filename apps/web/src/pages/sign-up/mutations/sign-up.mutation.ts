import { toast } from '@heroui/react';
import type {
  SignUpAccountRequest,
  SignUpAccountResponse,
  VerifyRegistrationRequest,
} from '@repo/shared';
import { startRegistration } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { ApiError } from '@/api/api-error';
import { ApiSignUpAccount } from '@/api/auth/account';
import { ApiVerifyRegistration } from '@/api/auth/passkey';
import { router } from '@/router';
import { queryClient } from '@/shared/lib/query-client';

export function useSignUpMutation() {
  return useMutation<void, Error, SignUpAccountRequest>({
    mutationFn: async (values) => {
      const registration: SignUpAccountResponse = await ApiSignUpAccount(values);

      const response = await startRegistration({
        optionsJSON: registration.options,
      });

      const verification: VerifyRegistrationRequest = {
        flowId: registration.flowId,
        response,
      };

      await ApiVerifyRegistration(verification);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['auth', 'session'],
      });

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
