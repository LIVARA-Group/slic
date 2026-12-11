import { Alert, Button, Card, Chip, ProgressBar, Separator } from '@heroui/react';
import {
  Check,
  Circle,
  Fingerprint,
  KeyRound,
  Laptop,
  Monitor,
  Plus,
  Smartphone,
} from 'lucide-react';
import { ConfirmButton } from '../components/ConfirmButton';
import { ListRow } from '../components/ListRow';
import { Page } from '../components/Page';
import { RecoveryPhraseDialog } from '../components/recovery-phrase/RecoveryPhraseDialog';
import type { SettingsDialogProps, SettingsPasskey, SettingsSession, SettingsUser } from '../types';

function DeviceIcon({ device }: { device: SettingsSession['device'] }) {
  if (device === 'mobile') return <Smartphone size={18} />;
  if (device === 'laptop') return <Laptop size={18} />;
  return <Monitor size={18} />;
}

export function SecurityTab({
  user,
  passkeys,
  sessions,
  hasRecoveryPhrase,
  onAddPasskey,
  onRemovePasskey,
  onRevokeSession,
  onRevokeOtherSessions,
  onRecoveryPhraseSaved,
}: Pick<
  SettingsDialogProps,
  | 'onAddPasskey'
  | 'onRemovePasskey'
  | 'onRevokeSession'
  | 'onRevokeOtherSessions'
  | 'onRecoveryPhraseSaved'
> & {
  user: SettingsUser;
  passkeys: SettingsPasskey[];
  sessions: SettingsSession[];
  hasRecoveryPhrase: boolean;
}) {
  const steps = [
    { label: 'Verify your email', done: user.emailVerified },
    { label: 'Add a passkey', done: passkeys.length >= 1 },
    { label: 'Add a backup passkey', done: passkeys.length >= 2 },
    { label: 'Save your recovery phrase', done: hasRecoveryPhrase },
  ];
  const done = steps.filter((step) => step.done).length;
  const hasOtherSessions = sessions.some((session) => !session.current);

  return (
    <Page title="Security" description="Passkeys, recovery phrase and signed-in devices.">
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">
            {done === steps.length
              ? 'Your account is well protected'
              : `${steps.length - done} ${steps.length - done === 1 ? 'step' : 'steps'} left`}
          </Card.Title>
          <Card.Description>
            A backup passkey and a recovery phrase mean losing one device never locks you out.
          </Card.Description>
        </Card.Header>

        <Card.Content className="gap-4">
          <ProgressBar aria-label="Account protection" value={(done / steps.length) * 100}>
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>

          <ul className="grid gap-2 sm:grid-cols-2">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-2 text-sm">
                {step.done ? (
                  <Check size={16} className="text-success" />
                ) : (
                  <Circle size={16} className="text-muted" />
                )}
                <span className={step.done ? 'text-muted' : ''}>{step.label}</span>
              </li>
            ))}
          </ul>
        </Card.Content>
      </Card>

      <Card>
        <Card.Header className="flex-row items-start justify-between gap-4">
          <div>
            <Card.Title className="text-base font-semibold">Passkeys</Card.Title>
            <Card.Description>Devices you can use to sign in.</Card.Description>
          </div>
          <Button size="sm" variant="outline" onPress={onAddPasskey}>
            <Plus size={14} />
            Add passkey
          </Button>
        </Card.Header>

        <Card.Content>
          {passkeys.length === 0 && (
            <p className="py-6 text-center text-sm text-muted">
              No passkeys yet. Add one to sign in without a password.
            </p>
          )}

          {passkeys.map((passkey, index) => (
            <div key={passkey.id}>
              {index > 0 && <Separator />}
              <ListRow
                icon={<Fingerprint size={18} />}
                title={passkey.name}
                subtitle={`${passkey.detail}, added ${passkey.added}`}
                badge={
                  passkey.current ? (
                    <Chip size="sm" variant="soft" color="success">
                      Current
                    </Chip>
                  ) : undefined
                }
                trailing={
                  <ConfirmButton
                    label="Remove"
                    title={`Remove ${passkey.name}?`}
                    description={
                      passkeys.length === 1
                        ? 'This is your only passkey. You’ll need your recovery phrase or email to sign in.'
                        : 'You won’t be able to sign in with this passkey anymore.'
                    }
                    confirmLabel="Remove passkey"
                    onConfirm={() => onRemovePasskey?.(passkey.id)}
                  />
                }
              />
            </div>
          ))}
        </Card.Content>

        {passkeys.length === 1 && (
          <Card.Footer>
            <Alert status="warning" className="w-full">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Only one passkey</Alert.Title>
                <Alert.Description>
                  Add a backup so losing this device doesn’t lock you out.
                </Alert.Description>
              </Alert.Content>
            </Alert>
          </Card.Footer>
        )}
      </Card>

      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Recovery phrase</Card.Title>
          <Card.Description>For when you can’t reach your email or your passkeys.</Card.Description>
        </Card.Header>

        <Card.Content className="flex-row items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-default text-muted">
            <KeyRound size={18} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {hasRecoveryPhrase ? 'Recovery phrase saved' : 'No recovery phrase yet'}
            </p>
            <p className="text-xs text-muted">
              {hasRecoveryPhrase
                ? 'Creating a new one makes the old phrase stop working.'
                : '12 words that restore your account if you lose every device.'}
            </p>
          </div>

          <RecoveryPhraseDialog saved={hasRecoveryPhrase} onSaved={onRecoveryPhraseSaved} />
        </Card.Content>
      </Card>

      <Card>
        <Card.Header className="flex-row items-start justify-between gap-4">
          <div>
            <Card.Title className="text-base font-semibold">Signed-in devices</Card.Title>
            <Card.Description>Where your account is currently signed in.</Card.Description>
          </div>

          {hasOtherSessions && (
            <ConfirmButton
              label="Sign out all others"
              title="Sign out all other devices?"
              description="Every device except this one will be signed out right away."
              confirmLabel="Sign out"
              variant="outline"
              onConfirm={onRevokeOtherSessions}
            />
          )}
        </Card.Header>

        <Card.Content>
          {sessions.map((session, index) => (
            <div key={session.id}>
              {index > 0 && <Separator />}
              <ListRow
                icon={<DeviceIcon device={session.device} />}
                title={session.name}
                subtitle={`${session.location}, ${session.lastActive.toLowerCase()}`}
                badge={
                  session.current ? (
                    <Chip size="sm" variant="soft" color="success">
                      This device
                    </Chip>
                  ) : undefined
                }
                trailing={
                  session.current ? undefined : (
                    <ConfirmButton
                      label="Sign out"
                      title={`Sign out ${session.name}?`}
                      description="This device will be signed out right away."
                      confirmLabel="Sign out"
                      onConfirm={() => onRevokeSession?.(session.id)}
                    />
                  )
                }
              />
            </div>
          ))}
        </Card.Content>
      </Card>
    </Page>
  );
}
