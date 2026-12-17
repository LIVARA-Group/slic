import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingSwitch } from '../../ui/SettingRow';

// TODO(mock): switches are uncontrolled and not saved yet.
export function NotificationsTab() {
  return (
    <Page title="Notifications" description="Choose what SLIC tells you about, and where.">
      <Section title="Email notifications">
        <Panel>
          <SettingSwitch
            defaultSelected
            title="Account activity"
            description="Changes to your profile, email and sign-in methods."
          />
          <SettingSwitch
            title="Weekly summary"
            description="A short digest of what happened this week."
          />
        </Panel>
      </Section>

      <Section title="Security alerts">
        <Panel>
          <SettingSwitch
            defaultSelected
            title="Email me about security events"
            description="New sign-ins, passkey changes and recovery updates."
          />
          <SettingSwitch defaultSelected title="Show alerts in the app" />
        </Panel>
      </Section>

      <Section title="Product updates">
        <Panel>
          <SettingSwitch
            title="New features and tips"
            description="Occasional emails when something worth knowing ships."
          />
        </Panel>
      </Section>
    </Page>
  );
}
