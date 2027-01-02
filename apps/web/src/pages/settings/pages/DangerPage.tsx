import { toast } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { api } from '@/api/api';
import { useAuth } from '@/features/auth/useAuth';
import { useProtectedMutation } from '@/features/reauth/useProtectedMutation';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { SettingRow } from '../ui/SettingRow';

export function DangerPage() {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const removeAccount = useProtectedMutation({
    mutationFn: () => api.delete('/auth/settings/account'),
    onSuccess: async () => {
      await refreshAuth();
      toast.success('Account deleted');
      await navigate({ to: '/sign-in' });
    },
    onError: () =>
      toast.danger('Account deletion failed', {
        description: 'Reauthenticate with a passkey and try again.',
      }),
  });
  const deactivateAccount = useProtectedMutation({
    mutationFn: () => api.post('/auth/settings/account/deactivate'),
    onSuccess: async () => {
      await refreshAuth();
      toast.success('Account deactivated', {
        description: 'Sign in with a passkey to reactivate it.',
      });
      await navigate({ to: '/sign-in' });
    },
    onError: () =>
      toast.danger('Account deactivation failed', {
        description: 'Reauthenticate with a passkey and try again.',
      }),
  });

  return (
    <Page title="Danger zone" description="These actions affect your whole account.">
      <Section
        title="Deactivate account"
        description="Signs out every device. Signing in with a passkey reactivates your account."
      >
        <Panel tone="danger">
          <SettingRow
            title="Deactivate your account"
            description="Your account stays stored but cannot be used until reactivated."
          >
            <ConfirmButton
              label="Deactivate"
              title="Deactivate your account?"
              description="All active sessions will end. You can reactivate by signing in with a passkey."
              confirmLabel="Deactivate account"
              variant="outline"
              onConfirm={() => deactivateAccount.mutate()}
              isPending={deactivateAccount.isPending}
            />
          </SettingRow>
        </Panel>
      </Section>
      <Section
        title="Delete account"
        description="Permanently removes your account and associated authentication data."
      >
        <Panel tone="danger">
          <SettingRow title="Delete your account" description="This cannot be undone.">
            <ConfirmButton
              label="Delete"
              title="Delete your account?"
              description="This permanently deletes your profile, passkeys, sessions and recovery credentials. This cannot be undone."
              confirmLabel="Delete account"
              variant="danger"
              onConfirm={() => removeAccount.mutate()}
              isPending={removeAccount.isPending}
            />
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
