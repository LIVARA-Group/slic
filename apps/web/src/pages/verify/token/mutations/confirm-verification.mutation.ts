import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '@/api/api';
import { authWhoamiQueryOptions } from '@/api/queries/auth/auth';

export function useConfirmVerificationMutation(token: string) {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation<void, Error, undefined>({
    mutationFn: async () => {
      await api.post(`/auth/email-verification/${token}/confirm`);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: authWhoamiQueryOptions.queryKey,
      });

      await router.invalidate();
    },
  });
}
