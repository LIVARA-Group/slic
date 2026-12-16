import { Alert, Button, Card, Chip, ProgressBar, Separator } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Check, Circle, KeyRound, Plus } from 'lucide-react';
import {
  settingsPasskeysQueryOptions,
  settingsSessionsQueryOptions,
} from '@/api/queries/auth/settings';
import { useRevokeAllSessionMutation } from '../../mutations/revoke-all-sessions.mutation';
import { useRevokeSessionMutation } from '../../mutations/revoke-session.mutation';
import type { SettingsDialogProps } from '../../types';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Page } from '../../ui/Page';
import { hasOtherSessions } from '../../utils/session.utils';
import { PasskeyRow } from '../PasskeyRow';
import { RecoveryPhraseDialog } from '../RecoveryPhraseDialog';
import { SessionRow } from '../SessionRow';

export function SecurityTab({
  user,
  hasRecoveryPhrase,
  onAddPasskey,
  onRemovePasskey,
  onRecoveryPhraseSaved,
}: Pick<
  SettingsDialogProps,
  'user' | 'onAddPasskey' | 'onRemovePasskey' | 'onRecoveryPhraseSaved'
> & {
  hasRecoveryPhrase: boolean;
}) {
  const { data: passkeys } = useQuery(settingsPasskeysQueryOptions);
  const { data: sessions } = useQuery(settingsSessionsQueryOptions);

  const steps = [
    { label: 'Verify your email', done: user.emailVerified },
    { label: 'Add a passkey', done: passkeys && passkeys.items.length >= 1 },
    { label: 'Add a backup passkey', done: passkeys && passkeys.items.length >= 2 },
    { label: 'Save your recovery phrase', done: hasRecoveryPhrase },
  ];
  const done = steps.filter((step) => step.done).length;

  const revokeAllSessions = useRevokeAllSessionMutation();
  const revokeSession = useRevokeSessionMutation();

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
          {!passkeys ||
            (passkeys.items.length === 0 && (
              <p className="py-6 text-center text-sm text-muted">
                No passkeys yet. Add one to sign in without a password.
              </p>
            ))}

          {passkeys?.items.map((passkey, index) => (
            <div key={passkey.id}>
              {index > 0 && <Separator />}

              <PasskeyRow
                passkey={passkey}
                activePasskey={passkeys.activePasskey}
                onRemove={onRemovePasskey}
              />
            </div>
          ))}
        </Card.Content>

        {passkeys?.items.length === 1 && (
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
            <Card.Description>
              Manage active sessions and review previous sign-ins.
            </Card.Description>
          </div>

          {hasOtherSessions(sessions) && (
            <ConfirmButton
              label="Sign out all"
              title="Sign out all devices?"
              description="Every device will be signed out right away."
              confirmLabel="Sign out"
              variant="outline"
              onConfirm={() => revokeAllSessions.mutate()}
              isPending={revokeAllSessions.isPending}
            />
          )}
        </Card.Header>

        <Card.Content className="gap-4">
          {/* Active sessions */}
          <section className="grid gap-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Active sessions</h3>
              <Chip size="sm" variant="soft">
                {sessions?.items.length ?? 0}
              </Chip>
            </div>

            {sessions?.items.length ? (
              sessions.items.map((session, index) => (
                <div key={session.id}>
                  {index > 0 && <Separator />}

                  <SessionRow
                    session={session}
                    currentSession={sessions.currentSession}
                    onRevoke={() => revokeSession.mutate(session.id)}
                  />
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-sm text-muted">No active sessions.</p>
            )}
          </section>

          {/* Session history */}
          {!!sessions?.history.length && (
            <>
              <Separator />

              <section className="grid gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Session history</h3>
                  <Chip size="sm" variant="soft">
                    {sessions.history.length}
                  </Chip>
                </div>

                {sessions.history.map((session, index) => (
                  <div key={session.id}>
                    {index > 0 && <Separator />}

                    <SessionRow session={session} currentSession={sessions.currentSession} />
                  </div>
                ))}
              </section>
            </>
          )}
        </Card.Content>
      </Card>
    </Page>
  );
}
