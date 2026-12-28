import { useSettingsUser } from '../hooks/useSettingsUser';
import { type LocalSettings, setLocalSetting, useLocalSettings } from '../lib/local-settings';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { NativeSelect, SettingRow } from '../ui/SettingRow';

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

function isDateFormat(value: string): value is LocalSettings['dateFormat'] {
  return value === 'dmy-dot' || value === 'mdy' || value === 'iso';
}

export function PreferencesPage() {
  const user = useSettingsUser();
  const settings = useLocalSettings(user.id);
  return (
    <Page title="Preferences" description="Time zone and date format for account activity.">
      <Section title="Date and time">
        <Panel>
          <SettingRow title="Time zone">
            <NativeSelect
              label="Time zone"
              options={TIME_ZONES}
              value={settings.timeZone}
              onChange={(value) => setLocalSetting(user.id, 'timeZone', value)}
            />
          </SettingRow>
          <SettingRow title="Date format">
            <NativeSelect
              label="Date format"
              options={DATE_FORMATS}
              value={settings.dateFormat}
              onChange={(value) => {
                if (isDateFormat(value)) setLocalSetting(user.id, 'dateFormat', value);
              }}
            />
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
