import { toast } from '@heroui/react';
import { passkeyAuthenticationResponseSchema } from '@repo/shared';
import { startAuthentication } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';

export async function reauthenticate(): Promise<void> {
  const { flowId, options } = await api.postValidated(
    '/auth/passkey/reauthentication',
    undefined,
    passkeyAuthenticationResponseSchema,
  );

  const response = await startAuthentication({
    optionsJSON: options,
  });

  await api.post('/auth/passkey/reauthentication/verify', {
    flowId,
    response,
  });
}

export function useReauthenticate() {
  return useMutation({
    mutationFn: reauthenticate,

    onSuccess: () => {
      toast.success('Reauthenticate successfully.');
    },

    onError: (error) => {
      toast.danger('Reauthenticate failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
