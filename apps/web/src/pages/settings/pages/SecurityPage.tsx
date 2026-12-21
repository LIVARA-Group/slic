import { buttonVariants, Chip } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Circle } from 'lucide-react';
import { settingsPasskeysQueryOptions } from '@/api/queries/auth/settings';
import { useHasRecoveryPhrase } from '../hooks/useHasRecoveryPhrase';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { Page } from '../ui/Page';
import { Panel, Section } from '../ui/Section';
import { SettingRow, SettingSwitch } from '../ui/SettingRow';

export function SecurityPage() {
  const user = useSettingsUser();
  const hasRecoveryPhrase = useHasRecoveryPhrase();
  const { data: passkeys } = useQuery(settingsPasskeysQueryOptions);
  const passkeyCount = passkeys?.items.length ?? 0;

  const steps = [
    { label: 'Verify your email', done: user.emailVerified },
    { label: 'Add a passkey', done: passkeyCount >= 1 },
    { label: 'Add a backup passkey', done: passkeyCount >= 2 },
    { label: 'Save your recovery phrase', done: hasRecoveryPhrase },
  ];
  const done = steps.filter((step) => step.done).length;
  const remaining = steps.length - done;
  const complete = remaining === 0;

  return (
    <Page title="Security" description="How your account is protected and how you sign in.">
      {/* Protection summary */}
      <div className="rounded-xl bg-default/30 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted">Protection level</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight">
              {done}
              <span className="text-muted"> / {steps.length}</span>
            </p>
          </div>
          <Chip size="sm" variant="soft" color={complete ? 'success' : 'warning'}>
            {complete
              ? 'Well protected'
              : `${remaining} ${remaining === 1 ? 'step' : 'steps'} left`}
          </Chip>
        </div>

        <div
          role="img"
          aria-label={`${done} of ${steps.length} steps done`}
          className="mt-5 grid grid-cols-4 gap-1.5"
        >
          {steps.map((step) => (
            <span
              key={step.label}
              className={`h-1.5 rounded-full ${step.done ? (complete ? 'bg-success' : 'bg-accent') : 'bg-default'}`}
            />
          ))}
        </div>

        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2.5 text-sm">
              {step.done ? (
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                  <Check size={12} strokeWidth={3} />
                </span>
              ) : (
                <Circle size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
              )}
              <span className={step.done ? 'text-muted' : 'font-medium'}>{step.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <Section title="Authentication" description="Ways to sign in and get back in.">
        <Panel>
          <SettingRow
            title="Passkeys"
            description={
              passkeys ? `${passkeyCount} registered` : 'Devices you can use to sign in.'
            }
          >
            <Link
              to="/settings/passkeys"
              className={buttonVariants({ size: 'sm', variant: 'tertiary' })}
            >
              Manage
            </Link>
          </SettingRow>
          <SettingRow
            title="Recovery phrase"
            description="For when you can’t reach your email or your passkeys."
          >
            <div className="flex items-center gap-3">
              <Chip size="sm" variant="soft" color={hasRecoveryPhrase ? 'success' : 'warning'}>
                {hasRecoveryPhrase ? 'Saved' : 'Not set'}
              </Chip>
              <Link
                to="/settings/recovery"
                className={buttonVariants({ size: 'sm', variant: 'tertiary' })}
              >
                Manage
              </Link>
            </div>
          </SettingRow>
        </Panel>
      </Section>

      {/* TODO(mock): the switches below aren't saved yet */}
      <Section title="Sign-in preferences">
        <Panel>
          <SettingSwitch
            defaultSelected
            title="Confirm sensitive actions with a passkey"
            description="Ask again before changing your email or removing a passkey."
          />
          <SettingSwitch
            defaultSelected
            title="Confirm new devices"
            description="Require approval from a signed-in device when you sign in somewhere new."
          />
          <SettingSwitch
            title="Sign out inactive devices"
            description="End sessions that have been idle for 30 days."
          />
        </Panel>
      </Section>

      <Section title="Security alerts">
        <Panel>
          <SettingSwitch defaultSelected title="Unusual sign-in activity" />
          <SettingSwitch defaultSelected title="Passkey added or removed" />
          <SettingSwitch defaultSelected title="Recovery phrase changed" />
        </Panel>
      </Section>
    </Page>
  );
}
