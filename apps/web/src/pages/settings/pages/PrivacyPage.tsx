import { Page } from '../ui/Page';
import { Section } from '../ui/Section';

export function PrivacyPage() {
  return (
    <Page title="Privacy" description="How SLIC handles account data.">
      <Section
        title="Data processing"
        description="The current app does not run analytics, crash reporting, or AI processing. There are no processing switches to configure."
      >
        <p className="text-sm text-muted">
          Your account data can be exported from Data & storage. Account deletion permanently
          removes the account and its related authentication records.
        </p>
      </Section>
    </Page>
  );
}
