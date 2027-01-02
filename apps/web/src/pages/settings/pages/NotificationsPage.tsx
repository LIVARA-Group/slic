import { Page } from '../ui/Page';
import { Section } from '../ui/Section';

export function NotificationsPage() {
  return (
    <Page title="Notifications" description="Manage messages sent by SLIC.">
      <Section
        title="Email"
        description="Email is currently used only for account verification. Notification delivery and channel preferences are not implemented."
      >
        <p className="text-sm text-muted">
          Verification messages are sent when you register or request another verification email.
        </p>
      </Section>
    </Page>
  );
}
