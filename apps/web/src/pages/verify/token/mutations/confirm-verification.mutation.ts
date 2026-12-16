import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { useAuth } from '@/shared/hooks/useAuth';

export function useConfirmVerificationMutation(token: string) {
  const { refreshAuth } = useAuth();
  const router = useRouter();

  return useMutation<void, Error, undefined>({
    mutationFn: async () => {
      await api.post(`/auth/email-verification/${token}/confirm`);
    },

    onSuccess: async () => {
      await refreshAuth();
      await router.invalidate();
    },
  });
}
