import { toast } from '@heroui/react';
import { type SuccessResponse, successResponseSchema } from '@repo/shared';
import { mutationOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { api } from '../api';
import { authWhoamiQueryOptions } from '../queries/auth/auth';
import { sessionQueryOptions } from '../queries/auth/session';

export const logoutSessionMutationOptions = mutationOptions({
  mutationFn: async (): Promise<SuccessResponse> => {
    return api.postValidated('/auth/session/logout', undefined, successResponseSchema);
  },
});

export function useLogoutSessionMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    ...logoutSessionMutationOptions,

    onSuccess: async () => {
      queryClient.setQueryData(authWhoamiQueryOptions.queryKey, null);
      queryClient.setQueryData(sessionQueryOptions.queryKey, null);

      await router.invalidate();

      toast.success('Successfully signed out');
    },
  });
}
