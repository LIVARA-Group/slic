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
import { type UpdateEmailRequest } from '@repo/shared';
import { useForm } from '@tanstack/react-form';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { formatDateTime } from '../lib/format';
import { useResendEmailVerifyMutation } from '@/features/account/api/resend-email-verify.mutation';
import { useUpdateEmailMutation } from '@/features/account/api/update-email.mutation';
import { Page } from '../ui/Page';
import { FormFooter, fieldClass, Panel, panelClass, Section } from '../ui/Section';
import { SettingRow } from '../ui/SettingRow';

export function AccountPage() {
  const user = useSettingsUser();
  const updateEmail = useUpdateEmailMutation();
  const resendEmailVerify = useResendEmailVerifyMutation();

  const form = useForm({
    defaultValues: {
      email: user.email,
    },

    onSubmit: async ({ value, formApi }) => {
      const payload: UpdateEmailRequest = {
        email: value.email.trim(),
      };

      await updateEmail.mutateAsync(payload);

      formApi.reset({
        email: payload.email,
      });
    },
  });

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
          <Button
            size="sm"
            isPending={resendEmailVerify.isPending}
            onPress={() => resendEmailVerify.mutate()}
          >
            Resend email
          </Button>
        </Alert>
      )}

      <Section
        title="Email"
        description="Used for verification and recovery. You don't sign in with it."
      >
        <Form
          className={panelClass}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="email"
            validators={{
              onChange: ({ value }) => {
                if (!value.trim()) return 'Email is required.';
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
                  return 'Enter a valid email address.';
                }
                return undefined;
              },
            }}
          >
            {(field) => (
              <TextField
                name={field.name}
                type="email"
                isRequired
                isInvalid={field.state.meta.errors.length > 0}
                className={fieldClass}
              >
                <Label>Email address</Label>
                <Input
                  type="email"
                  autoComplete="email"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                  placeholder="you@example.com"
                />
                <Description className="sm:col-start-2">
                  If you change it, you'll need to verify the new address.
                </Description>
                <FieldError className="sm:col-start-2">
                  {field.state.meta.errors.join(', ')}
                </FieldError>
              </TextField>
            )}
          </form.Field>

          <form.Subscribe
            selector={(state) => ({
              isDirty: state.isDirty,
              canSubmit: state.canSubmit,
              isSubmitting: state.isSubmitting,
            })}
          >
            {({ isDirty, canSubmit, isSubmitting }) => (
              <FormFooter
                isDirty={isDirty}
                canSubmit={canSubmit}
                isSubmitting={isSubmitting || updateEmail.isPending}
                onReset={() => form.reset()}
              />
            )}
          </form.Subscribe>
        </Form>
      </Section>

      <Section title="Account details">
        <Panel>
          <SettingRow title="Email verification">
            <Chip size="sm" variant="soft" color={user.emailVerified ? 'success' : 'warning'}>
              {user.emailVerified ? 'Verified' : 'Not verified'}
            </Chip>
          </SettingRow>

          <SettingRow title="Account ID" description="Share it with support if you need help.">
            <span className="font-mono text-xs">{user.id}</span>
          </SettingRow>

          <SettingRow title="Account created">
            <span className="text-sm text-muted">{formatDateTime(user.createdAt)}</span>
          </SettingRow>
        </Panel>
      </Section>
    </Page>
  );
}
