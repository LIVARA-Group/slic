import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { NativeSelect, SettingRow } from '../../ui/SettingRow';

// TODO(mock): selections aren't saved or applied yet (formatDateTime still uses a fixed format).
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'uk', label: 'Українська' },
  { value: 'pl', label: 'Polski' },
  { value: 'de', label: 'Deutsch' },
];

const TIME_ZONES = [
  { value: 'auto', label: 'Automatic (device)' },
  { value: 'Europe/Kyiv', label: 'Kyiv (UTC+2)' },
  { value: 'Europe/Berlin', label: 'Berlin (UTC+1)' },
  { value: 'Europe/London', label: 'London (UTC+0)' },
  { value: 'America/New_York', label: 'New York (UTC−5)' },
];

const DATE_FORMATS = [
  { value: 'dmy-dot', label: '31.12.2026' },
  { value: 'mdy', label: '12/31/2026' },
  { value: 'iso', label: '2026-12-31' },
];

export function PreferencesTab() {
  return (
    <Page title="Preferences" description="Language, time and date.">
      <Section title="Language">
        <Panel>
          <SettingRow title="Interface language" description="Used for menus and messages.">
            <NativeSelect label="Interface language" options={LANGUAGES} defaultValue="en" />
          </SettingRow>
        </Panel>
      </Section>

      <Section title="Date and time">
        <Panel>
          <SettingRow title="Time zone" description="Used for session times and notifications.">
            <NativeSelect label="Time zone" options={TIME_ZONES} defaultValue="auto" />
          </SettingRow>
          <SettingRow title="Date format">
            <NativeSelect label="Date format" options={DATE_FORMATS} defaultValue="dmy-dot" />
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
