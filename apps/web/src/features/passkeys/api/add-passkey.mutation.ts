import { toast } from '@heroui/react';
import {
  type PasskeyRegistrationRequest,
  passkeyRegistrationResponseSchema,
  successResponseSchema,
} from '@repo/shared';
import { startRegistration } from '@simplewebauthn/browser';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { settingsPasskeysQueryOptions } from '@/features/settings-queries';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';
import { queryClient } from '@/shared/lib/query-client';

export function useAddPasskeyMutation() {
  return useProtectedMutation<void, Error, undefined>({
    mutationFn: async (values) => {
      const registration = await api.post(
        '/auth/passkey/registration',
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

      await api.post('/auth/passkey/registration/verify', verification, successResponseSchema);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: settingsPasskeysQueryOptions.queryKey,
      });

      toast.success('Passkey registered successfully.');
    },

    onError: (error) => {
      toast.danger('Passkey registration failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
