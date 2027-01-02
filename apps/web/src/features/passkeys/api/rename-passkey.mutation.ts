import { toast } from '@heroui/react';
import { successResponseSchema } from '@repo/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { settingsPasskeysQueryOptions } from '@/features/settings-queries';
import { queryClient } from '@/shared/lib/query-client';

export function useRenamePasskeyMutation() {
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api.patch(`/auth/passkey/${encodeURIComponent(id)}`, { name }, successResponseSchema),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: settingsPasskeysQueryOptions.queryKey });
      toast.success('Passkey renamed.');
    },
    onError: (error) => toast.danger('Rename failed.', { description: error.message }),
  });
}
