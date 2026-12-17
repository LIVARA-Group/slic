import { Button, Chip } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Check, Circle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { settingsPasskeysQueryOptions } from '@/api/queries/auth/settings';
import type { TabId } from '../../lib/nav';
import type { SettingsDialogProps } from '../../types';
import { Page } from '../../ui/Page';
import { Panel, Section } from '../../ui/Section';
import { SettingRow, SettingSwitch } from '../../ui/SettingRow';

type Props = Pick<SettingsDialogProps, 'user'> & {
  hasRecoveryPhrase: boolean;
  onNavigate: (tab: TabId) => void;
};

export function SecurityTab({ user, hasRecoveryPhrase, onNavigate }: Props) {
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
      {/* Protection summary: one segment per step */}
      <div className="rounded-2xl border border-separator bg-default/20 p-5">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold">
              {complete
                ? 'Your account is well protected'
                : `${remaining} ${remaining === 1 ? 'step' : 'steps'} left to protect your account`}
            </h3>
            <p className="mt-1 text-sm text-muted">
              A backup passkey and a recovery phrase mean losing one device never locks you out.
            </p>
          </div>
          {complete ? (
            <ShieldCheck className="size-7 shrink-0 text-success" />
          ) : (
            <ShieldAlert className="size-7 shrink-0 text-warning" />
          )}
        </div>

        <div
          role="img"
          aria-label={`${done} of ${steps.length} steps done`}
          className="mt-5 grid grid-cols-4 gap-1.5"
        >
          {steps.map((step) => (
            <span
              key={step.label}
              className={`h-1.5 rounded-full transition-colors ${
                step.done ? (complete ? 'bg-success' : 'bg-accent') : 'bg-default'
              }`}
            />
          ))}
        </div>

        <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2 text-sm">
              {step.done ? (
                <Check size={16} className="shrink-0 text-success" />
              ) : (
                <Circle size={16} className="shrink-0 text-muted" />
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
            <Button size="sm" variant="tertiary" onPress={() => onNavigate('passkeys')}>
              Manage
            </Button>
          </SettingRow>
          <SettingRow
            title="Recovery phrase"
            description="For when you can’t reach your email or your passkeys."
          >
            <div className="flex items-center gap-3">
              <Chip size="sm" variant="soft" color={hasRecoveryPhrase ? 'success' : 'warning'}>
                {hasRecoveryPhrase ? 'Saved' : 'Not set'}
              </Chip>
              <Button size="sm" variant="tertiary" onPress={() => onNavigate('recovery')}>
                Manage
              </Button>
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
