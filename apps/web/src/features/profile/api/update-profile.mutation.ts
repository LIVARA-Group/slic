import { toast } from '@heroui/react';
import { successResponseSchema, type UpdateProfileRequest } from '@repo/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { authWhoamiQueryOptions } from '@/features/auth/api/auth';
import { queryClient } from '@/shared/lib/query-client';

export function useUpdateProfileMutation() {
  return useMutation<void, Error, UpdateProfileRequest>({
    mutationFn: async (values) => {
      await api.patch('/profile', values, successResponseSchema);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: authWhoamiQueryOptions.queryKey,
      });

      toast.success('Profile update successfully.');
    },

    onError: (error) => {
      toast.danger('Failed to update profile.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
