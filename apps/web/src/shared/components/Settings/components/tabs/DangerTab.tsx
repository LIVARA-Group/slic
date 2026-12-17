import { ConfirmButton } from '../../ui/ConfirmButton';
import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingRow } from '../../ui/SettingRow';

// TODO(mock): wire onConfirm to the real mutations
export function DangerTab() {
  return (
    <Page title="Danger zone" description="These actions affect your whole account.">
      <Section title="Deactivate account">
        <Panel tone="danger">
          <SettingRow
            title="Deactivate your account"
            description="Hides your profile and signs you out everywhere. You can come back by signing in again."
          >
            <ConfirmButton
              label="Deactivate"
              title="Deactivate your account?"
              description="You’ll be signed out on every device. Sign in again to reactivate."
              confirmLabel="Deactivate"
              variant="outline"
            />
          </SettingRow>
        </Panel>
      </Section>

      <Section title="Delete account">
        <Panel tone="danger">
          <SettingRow
            title="Delete your account"
            description="Permanently removes your account and data. This can’t be undone."
          >
            <ConfirmButton
              label="Delete"
              title="Delete your account?"
              description="Your account and all of its data will be permanently deleted. This can’t be undone."
              confirmLabel="Delete account"
              variant="danger"
            />
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
