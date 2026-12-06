import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';

export function useConfirmVerificationMutation(token: string) {
  return useMutation<void, Error, undefined>({
    mutationFn: async () => {
      await api.post(`/auth/email-verification/${token}/confirm`);
    },
  });
}
