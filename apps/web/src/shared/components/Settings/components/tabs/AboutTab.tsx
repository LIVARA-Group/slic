import { MOCK } from '../../lib/mock';
import { LinkRow } from '../../ui/LinkRow';
import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingRow } from '../../ui/SettingRow';

// TODO(mock): version, build and links
export function AboutTab() {
  return (
    <Page title="About" description="Version and legal.">
      <Section title="SLIC">
        <Panel>
          <SettingRow title="Version">
            <span className="font-mono text-xs text-muted">
              {MOCK.version} ({MOCK.build})
            </span>
          </SettingRow>
          <LinkRow label="Changelog" />
        </Panel>
      </Section>

      <Section title="Legal">
        <Panel>
          <LinkRow label="Terms of service" />
          <LinkRow label="Privacy policy" />
        </Panel>
      </Section>
    </Page>
  );
}
