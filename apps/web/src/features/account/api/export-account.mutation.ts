import { toast } from '@heroui/react';
import { api } from '@/api/api';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';

type AccountExport = { account: { id: string } | null };

export function useExportAccountMutation() {
  return useProtectedMutation<AccountExport, Error, void>({
    mutationFn: () => api.get<AccountExport>('/auth/settings/export'),
    onSuccess: (result) => {
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `slic-account-${result.account?.id ?? 'export'}.json`;
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => toast.danger('Export failed', { description: 'Please try again.' }),
  });
}
