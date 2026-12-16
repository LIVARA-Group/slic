import {
  Alert,
  Avatar,
  Button,
  Card,
  Chip,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  TextField,
} from '@heroui/react';
import type { SettingsDialogProps } from '../../types';
import { Page } from '../../ui/Page';

type Props = Pick<SettingsDialogProps, 'user' | 'onUpdateProfile' | 'onVerifyEmail'>;

export function AccountTab({ user, onUpdateProfile, onVerifyEmail }: Props) {
  return (
    <Page title="Account" description="Your profile and sign-in details.">
      <Card>
        <Card.Content className="flex-row items-center gap-4">
          <Avatar size="lg">
            {/*{user.avatarUrl && <Avatar.Image src={user.avatarUrl} alt={user.username} />}*/}
            <Avatar.Fallback>{user.username.charAt(0).toUpperCase()}</Avatar.Fallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">@{user.username}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
          <Chip size="sm" variant="soft" color={user.emailVerified ? 'success' : 'warning'}>
            {user.emailVerified ? 'Verified' : 'Not verified'}
          </Chip>
        </Card.Content>
      </Card>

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

      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Sign-in details</Card.Title>
          <Card.Description>
            Your email is for verification and recovery. You don’t sign in with it.
          </Card.Description>
        </Card.Header>
        <Form
          key={`${user.username}:${user.email}`}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);

            const username = data.get('username');
            const email = data.get('email');

            if (typeof username !== 'string' || typeof email !== 'string') {
              return;
            }

            onUpdateProfile?.({
              username: username.trim(),
              email: email.trim(),
            });
          }}
        >
          <Card.Content className="flex flex-col gap-4">
            <TextField name="username" defaultValue={user.username} isRequired>
              <Label>Username</Label>
              <Input autoComplete="username" />
              <FieldError />
            </TextField>
            <TextField name="email" type="email" defaultValue={user.email} isRequired>
              <Label>Email address</Label>
              <Input autoComplete="email" />
              <Description>If you change it, you’ll need to verify the new address.</Description>
              <FieldError />
            </TextField>
          </Card.Content>
          <Card.Footer className="justify-end gap-2">
            <Button type="reset" variant="tertiary">
              Reset
            </Button>
            <Button type="submit">Save changes</Button>
          </Card.Footer>
        </Form>
      </Card>
    </Page>
  );
}
