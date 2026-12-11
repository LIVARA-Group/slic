import { toast } from '@heroui/react';
import {
  type SignInAccountRequest,
  signInAccountResponseSchema,
  successResponseSchema,
  type VerifyAuthenticationRequest,
} from '@repo/shared';
import { startAuthentication } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { queryClient } from '@/shared/lib/query-client';

export function useSignInMutation() {
  const router = useRouter();

  return useMutation<void, Error, SignInAccountRequest>({
    mutationFn: async (values) => {
      const username = values.username?.trim();

      const authentication = await api.postValidated(
        '/auth/sign-in',
        username ? { username } : {},
        signInAccountResponseSchema,
      );

      const response = await startAuthentication({
        optionsJSON: authentication.options,
      });

      const verification: VerifyAuthenticationRequest = {
        flowId: authentication.flowId,
        response,
      };

      await api.postValidated('/auth/sign-in/verify', verification, successResponseSchema);

      await queryClient.invalidateQueries();
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['auth', 'session'],
      });

      await router.invalidate();

      toast.success('Signed in successfully.');
    },

    onError: (error) => {
      toast.danger('Sign-in failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
