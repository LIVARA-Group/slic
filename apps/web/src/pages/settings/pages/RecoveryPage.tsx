import { Button, Chip } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Fingerprint, KeyRound, Mail, Trash2 } from 'lucide-react';
import { settingsPasskeysQueryOptions } from '@/features/settings-queries';
import { RecoveryPhraseSetup } from '@/features/recovery/RecoveryPhraseSetup';
import { useRecoveryPhrases } from '@/features/recovery/useRecoveryPhrases';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { formatDateTime } from '../lib/format';
import { useDeletePhraseMutation } from '@/features/recovery/api/delete-phrase.mutation';
import { Page } from '../ui/Page';
import { Row } from '../ui/Row';
import { Panel, Section } from '../ui/Section';

export function RecoveryPage() {
  const user = useSettingsUser();

  const { phrases, hasRecoveryPhrase, isPending: isPhrasesPending } = useRecoveryPhrases();

  const { data: passkeys } = useQuery(settingsPasskeysQueryOptions);

  const hasBackupPasskey = (passkeys?.items.length ?? 0) >= 2;

  const deleteMutation = useDeletePhraseMutation();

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

      {!isPhrasesPending && phrases.length === 0 && (
        <RecoveryPhraseSetup hasRecoveryPhrase={hasRecoveryPhrase} />
      )}
      {/*<RecoveryPhraseSetup hasRecoveryPhrase={hasRecoveryPhrase} />*/}

      {!isPhrasesPending && phrases.length > 0 && (
        <Section title="Registered phrases" description="Manage and review your recovery phrases.">
          <Panel>
            {phrases.map((phrase) => (
              <Row
                key={phrase.id}
                icon={<KeyRound size={18} />}
                title={`Recovery phrase · ${phrase.id.slice(0, 8)}`}
                meta={[
                  phrase.confirmedAt
                    ? `Confirmed ${formatDateTime(phrase.confirmedAt)}`
                    : 'Awaiting confirmation',
                  phrase.usedAt ? `Last used ${formatDateTime(phrase.usedAt)}` : 'Never used',
                ]}
                trailing={
                  <div className="flex items-center gap-2">
                    <Chip
                      size="sm"
                      variant="soft"
                      color={phrase.confirmedAt ? 'success' : 'warning'}
                    >
                      {phrase.confirmedAt ? 'Active' : 'Pending'}
                    </Chip>

                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label="Delete recovery phrase"
                      isDisabled={deleteMutation.isPending}
                      isPending={
                        deleteMutation.isPending && deleteMutation.variables?.id === phrase.id
                      }
                      onPress={() => deleteMutation.mutate({ id: phrase.id })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                }
              />
            ))}
          </Panel>
        </Section>
      )}
    </Page>
  );
}
