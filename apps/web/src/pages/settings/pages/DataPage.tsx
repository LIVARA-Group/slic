import { Button } from '@heroui/react';
import { useExportAccountMutation } from '@/features/account/api/export-account.mutation';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { SettingRow } from '../ui/SettingRow';

export function DataPage() {
  const exportAccount = useExportAccountMutation();

  return (
    <Page title="Data & storage" description="What you store, and how to move it.">
      <Section title="Export">
        <Panel>
          <SettingRow
            title="Export account details"
            description="Download your profile, sign-in devices, recovery status and preferences."
          >
            <Button
              size="sm"
              variant="outline"
              isPending={exportAccount.isPending}
              onPress={() => exportAccount.mutate()}
            >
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
