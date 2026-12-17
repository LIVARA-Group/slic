import {
  Alert,
  Button,
  Chip,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  TextField,
} from '@heroui/react';
import { Copy } from 'lucide-react';
import { MOCK } from '../../lib/mock';
import type { SettingsDialogProps } from '../../types';
import { Page } from '../../ui/Page';
import { FormFooter, fieldClass, Panel, panelClass, Section } from '../../ui/Section';
import { SettingRow } from '../../ui/SettingRow';

type Props = Pick<SettingsDialogProps, 'user' | 'onUpdateProfile' | 'onVerifyEmail'>;

export function AccountTab({ user, onUpdateProfile, onVerifyEmail }: Props) {
  return (
    <Page title="Account" description="Your email and account details.">
      {!user.emailVerified && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Verify your email</Alert.Title>
            <Alert.Description>
              We use it for account recovery. Until it’s verified, recovery by email won’t work.
            </Alert.Description>
          </Alert.Content>
          <Button size="sm" onPress={onVerifyEmail}>
            Verify
          </Button>
        </Alert>
      )}

      <Section
        title="Email"
        description="Used for verification and recovery. You don’t sign in with it."
      >
        <Form
          key={user.email}
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
            const email = new FormData(event.currentTarget).get('email');
            if (typeof email !== 'string') return;

            onUpdateProfile?.({ username: user.username, email: email.trim() });
          }}
        >
          <TextField
            name="email"
            type="email"
            defaultValue={user.email}
            isRequired
            className={fieldClass}
          >
            <Label>Email address</Label>
            <Input autoComplete="email" />
            <Description className="sm:col-start-2">
              If you change it, you’ll need to verify the new address.
            </Description>
            <FieldError className="sm:col-start-2" />
          </TextField>

          <FormFooter />
        </Form>
      </Section>

      <Section title="Account details">
        <Panel>
          <SettingRow title="Email verification">
            <Chip size="sm" variant="soft" color={user.emailVerified ? 'success' : 'warning'}>
              {user.emailVerified ? 'Verified' : 'Not verified'}
            </Chip>
          </SettingRow>

          {/* TODO(mock): take the id and creation date from the user object */}
          <SettingRow title="Account ID" description="Share it with support if you need help.">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs">{MOCK.accountId}</span>
              <Button
                isIconOnly
                size="sm"
                variant="tertiary"
                aria-label="Copy account ID"
                onPress={() => void navigator.clipboard?.writeText(MOCK.accountId)}
              >
                <Copy size={14} />
              </Button>
            </div>
          </SettingRow>

          <SettingRow title="Account created">
            <span className="text-sm text-muted">{MOCK.createdAt}</span>
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
