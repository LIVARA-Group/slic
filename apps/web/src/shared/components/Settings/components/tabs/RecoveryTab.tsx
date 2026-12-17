import { Chip } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Fingerprint, KeyRound, Mail } from 'lucide-react';
import { settingsPasskeysQueryOptions } from '@/api/queries/auth/settings';
import type { SettingsDialogProps } from '../../types';
import { Page } from '../../ui/Page';
import { Row } from '../../ui/Row';
import { Panel, Section } from '../../ui/Section';
import { RecoveryPhraseDialog } from '../RecoveryPhraseDialog';

type Props = Pick<SettingsDialogProps, 'user' | 'onRecoveryPhraseSaved'> & {
  hasRecoveryPhrase: boolean;
};

export function RecoveryTab({ user, hasRecoveryPhrase, onRecoveryPhraseSaved }: Props) {
  const { data: passkeys } = useQuery(settingsPasskeysQueryOptions);
  const hasBackupPasskey = (passkeys?.items.length ?? 0) >= 2;

  return (
    <Page title="Recovery" description="Ways to get back into your account if you lose access.">
      <Section title="Recovery status">
        <Panel>
          <Row
            icon={<Mail size={18} />}
            title="Email recovery"
            meta={[user.emailVerified ? user.email : 'Verify your email to turn this on.']}
            trailing={
              <Chip size="sm" variant="soft" color={user.emailVerified ? 'success' : 'warning'}>
                {user.emailVerified ? 'Ready' : 'Unavailable'}
              </Chip>
            }
          />
          <Row
            icon={<Fingerprint size={18} />}
            title="Backup passkey"
            meta={['A second device that can sign you in.']}
            trailing={
              <Chip size="sm" variant="soft" color={hasBackupPasskey ? 'success' : 'warning'}>
                {hasBackupPasskey ? 'Added' : 'Missing'}
              </Chip>
            }
          />
          <Row
            icon={<KeyRound size={18} />}
            title="Recovery phrase"
            meta={['12 words that restore your account.']}
            trailing={
              <Chip size="sm" variant="soft" color={hasRecoveryPhrase ? 'success' : 'warning'}>
                {hasRecoveryPhrase ? 'Saved' : 'Not set'}
              </Chip>
            }
          />
        </Panel>
      </Section>

      <Section
        title="Recovery phrase"
        description="For when you can’t reach your email or your passkeys."
      >
        <Panel>
          <Row
            icon={<KeyRound size={18} />}
            title={hasRecoveryPhrase ? 'Recovery phrase saved' : 'No recovery phrase yet'}
            meta={[
              hasRecoveryPhrase
                ? 'Creating a new one makes the old phrase stop working.'
                : 'It’s shown once, so have somewhere safe to write it down.',
            ]}
            trailing={
              <RecoveryPhraseDialog saved={hasRecoveryPhrase} onSaved={onRecoveryPhraseSaved} />
            }
          />
        </Panel>
      </Section>
    </Page>
  );
}
