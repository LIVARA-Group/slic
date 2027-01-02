import { toast } from '@heroui/react';
import { type SuccessResponse, successResponseSchema } from '@repo/shared';
import { mutationOptions, useMutation } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import { api } from '@/api/api';

export const logoutSessionMutationOptions = mutationOptions({
  mutationFn: async (): Promise<SuccessResponse> => {
    return api.post('/auth/session/logout', undefined, successResponseSchema);
  },
});

export function useLogoutSessionMutation() {
  const { refreshAuth } = useAuth();

  return useMutation({
    ...logoutSessionMutationOptions,

    onSuccess: async () => {
      await refreshAuth();

      toast.success('Successfully signed out');
    },
  });
}
