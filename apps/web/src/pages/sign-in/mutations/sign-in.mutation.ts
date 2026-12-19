import { toast } from '@heroui/react';
import {
  type PasskeyAuthenticationRequest,
  passkeyAuthenticationResponseSchema,
  type SignInAccountRequest,
  successResponseSchema,
} from '@repo/shared';
import { startAuthentication } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { useAuth } from '@/shared/hooks/useAuth';
import { queryClient } from '@/shared/lib/query-client';

export function useSignInMutation() {
  const { refreshAuth } = useAuth();
  const router = useRouter();

  return useMutation<void, Error, SignInAccountRequest>({
    mutationFn: async (values) => {
      const username = values.username?.trim();

      const authentication = await api.postValidated(
        '/auth/sign-in',
        username ? { username } : {},
        passkeyAuthenticationResponseSchema,
      );

      const response = await startAuthentication({
        optionsJSON: authentication.options,
      });

      const verification: PasskeyAuthenticationRequest = {
        flowId: authentication.flowId,
        response,
      };

      await api.postValidated('/auth/sign-in/verify', verification, successResponseSchema);

      await queryClient.invalidateQueries();
    },

    onSuccess: async () => {
      await refreshAuth();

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
