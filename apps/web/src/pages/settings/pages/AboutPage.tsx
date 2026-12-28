import { useQuery } from '@tanstack/react-query';
import { statusQuery } from '@/api/queries/status';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { SettingRow } from '../ui/SettingRow';

export function AboutPage() {
  const { data } = useQuery(statusQuery);
  return (
    <Page title="About" description="About SLIC.">
      <Section title="API">
        <Panel>
          <SettingRow title="Version">
            <span className="font-mono text-xs text-muted">{data?.version ?? 'Unavailable'}</span>
          </SettingRow>
          <SettingRow title="Environment">
            <span className="text-sm capitalize text-muted">
              {data?.environment ?? 'Unavailable'}
            </span>
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
