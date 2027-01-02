import { toast } from '@heroui/react';
import {
  passkeyRegistrationResponseSchema,
  type RecoverAccountRequest,
  successResponseSchema,
} from '@repo/shared';
import { startRegistration } from '@simplewebauthn/browser';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { useAuth } from '@/features/auth/useAuth';

export function useRecoverAccountMutation() {
  const { refreshAuth } = useAuth();
  const router = useRouter();

  return useMutation<void, Error, RecoverAccountRequest>({
    mutationFn: async (values) => {
      const { flowId, options } = await api.post(
        '/auth/recovery',
        values,
        passkeyRegistrationResponseSchema,
      );
      const response = await startRegistration({ optionsJSON: options });
      await api.post('/auth/recovery/verify', { flowId, response }, successResponseSchema);
    },
    onSuccess: async () => {
      await refreshAuth();
      await router.invalidate();
      toast.success('Account recovered.', {
        description: 'Old passkeys were removed. Generate a new recovery phrase in settings.',
      });
    },
    onError: (error) => toast.danger('Recovery failed.', { description: error.message }),
  });
}
