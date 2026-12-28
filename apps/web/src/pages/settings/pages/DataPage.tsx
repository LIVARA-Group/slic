import { Button, toast } from '@heroui/react';
import { api } from '@/api/api';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { SettingRow } from '../ui/SettingRow';

export function DataPage() {
  const exportAccount = async () => {
    try {
      const result = await api.get<{ account: { id: string } | null }>('/auth/settings/export');
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `slic-account-${result.account?.id ?? 'export'}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.danger('Export failed', { description: 'Please try again.' });
    }
  };

  return (
    <Page title="Data & storage" description="What you store, and how to move it.">
      <Section title="Export">
        <Panel>
          <SettingRow
            title="Export account details"
            description="Download your profile, sign-in devices, recovery status and preferences."
          >
            <Button size="sm" variant="outline" onPress={exportAccount}>
              Export
            </Button>
          </SettingRow>
          <p className="py-4 text-sm text-muted">
            Notes, attachments and backups are not part of the current SLIC account data model.
          </p>
        </Panel>
      </Section>
    </Page>
  );
}
