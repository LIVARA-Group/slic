import { Button, ProgressBar } from '@heroui/react';
import { MOCK } from '../../lib/mock';
import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingRow, SettingSwitch } from '../../ui/SettingRow';

// TODO(mock): usage numbers and all actions are placeholders.
export function DataTab() {
  const { usedGb, totalGb } = MOCK.storage;

  return (
    <Page title="Data & storage" description="What you store, and how to move it.">
      <Section title="Storage usage">
        <div className="rounded-2xl border border-separator bg-default/20 p-4">
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-sm font-medium">
              {usedGb} GB <span className="font-normal text-muted">of {totalGb} GB used</span>
            </p>
            <p className="text-xs text-muted">{Math.round((usedGb / totalGb) * 100)}%</p>
          </div>
          <ProgressBar aria-label="Storage used" value={(usedGb / totalGb) * 100}>
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
        </div>
      </Section>

      <Section title="Attachments">
        <Panel>
          <SettingRow title="Manage attachments" description="Review and remove large files.">
            <Button size="sm" variant="tertiary">
              Open
            </Button>
          </SettingRow>
        </Panel>
      </Section>

      <Section title="Export, import and backup">
        <Panel>
          <SettingRow title="Export data" description="Download a copy of your data.">
            <Button size="sm" variant="outline">
              Export
            </Button>
          </SettingRow>
          <SettingRow title="Import data" description="Bring data in from a SLIC export.">
            <Button size="sm" variant="outline">
              Import
            </Button>
          </SettingRow>
          <SettingSwitch
            title="Automatic backup"
            description="Back up your data once a week."
            defaultSelected
          />
          <SettingRow title="Back up now" description="Last backup: never.">
            <Button size="sm" variant="tertiary">
              Back up
            </Button>
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
