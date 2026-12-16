import { toast } from '@heroui/react';
import { type SuccessResponse, successResponseSchema } from '@repo/shared';
import { mutationOptions, useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { useAuth } from '@/shared/hooks/useAuth';

export const revokeAllSessionMutationOptions = mutationOptions({
  mutationFn: async (): Promise<SuccessResponse> => {
    return api.postValidated('/auth/session/logout-all', undefined, successResponseSchema);
  },
});

export function useRevokeAllSessionMutation() {
  const { refreshAuth } = useAuth();

  return useMutation({
    ...revokeAllSessionMutationOptions,

    onSuccess: async () => {
      await refreshAuth();

      toast.success('Successfully signed out all sessions');
    },
  });
}
