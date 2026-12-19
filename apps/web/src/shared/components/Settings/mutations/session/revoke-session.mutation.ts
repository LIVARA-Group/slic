import { toast } from '@heroui/react';
import { type SessionSchema, type SuccessResponse, successResponseSchema } from '@repo/shared';
import { mutationOptions, useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { settingsSessionsQueryOptions } from '@/api/queries/auth/settings';
import { queryClient } from '@/shared/lib/query-client';

export const revokeSessionMutationOptions = mutationOptions({
  mutationFn: async (sessionId: SessionSchema['id']): Promise<SuccessResponse> => {
    return api.postValidated(`/auth/session/logout/${sessionId}`, undefined, successResponseSchema);
  },
});

export function useRevokeSessionMutation() {
  return useMutation({
    ...revokeSessionMutationOptions,

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: settingsSessionsQueryOptions.queryKey,
      });

      toast.success('Successfully signed out session');
    },
  });
}
