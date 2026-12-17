import { Button } from '@heroui/react';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingRow, SettingSwitch } from '../../ui/SettingRow';

// TODO(mock): switches and actions aren't wired yet.
export function PrivacyTab() {
  return (
    <Page title="Privacy" description="Control your data and how it’s used.">
      <Section title="Personal data">
        <Panel>
          <SettingRow title="Download your data" description="Everything we store about you.">
            <Button size="sm" variant="outline">
              Request
            </Button>
          </SettingRow>
          <SettingRow title="Clear activity history" description="Removes past sign-in records.">
            <ConfirmButton
              label="Clear"
              title="Clear activity history?"
              description="Your sign-in history will be removed. This can’t be undone."
              confirmLabel="Clear history"
              variant="outline"
            />
          </SettingRow>
        </Panel>
      </Section>

      <Section title="Data processing">
        <Panel>
          <SettingSwitch
            title="Usage analytics"
            description="Share anonymous data on how you use SLIC."
          />
          <SettingSwitch
            defaultSelected
            title="Crash reports"
            description="Send error details so we can fix problems."
          />
        </Panel>
      </Section>

      <Section title="AI permissions">
        <Panel>
          <SettingSwitch
            defaultSelected
            title="Use AI features"
            description="Turn assistant features on or off for your account."
          />
          <SettingSwitch
            title="Let AI read my attachments"
            description="Needed for summaries and search inside files."
          />
          <SettingSwitch
            title="Improve models with my content"
            description="Off by default. Your content is never used unless you turn this on."
          />
        </Panel>
      </Section>
    </Page>
  );
}
