import { toast } from '@heroui/react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/api';
import { ApiError } from '@/api/api-error';
import { authWhoamiQueryOptions } from '@/features/auth/api/auth';
import { queryClient } from '@/shared/lib/query-client';

export function useUploadAvatarMutation() {
  return useMutation<void, Error, File>({
    mutationFn: async (file) => {
      const formData = new FormData();
      formData.append('avatar', file);

      await api.put('/profile/avatar', formData);
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: authWhoamiQueryOptions.queryKey,
      });

      toast.success('Avatar uploaded successfully.');
    },

    onError: (error) => {
      toast.danger('Avatar upload failed.', {
        description:
          error instanceof ApiError
            ? error.message
            : error.message || 'An unexpected error occurred.',
      });
    },
  });
}
