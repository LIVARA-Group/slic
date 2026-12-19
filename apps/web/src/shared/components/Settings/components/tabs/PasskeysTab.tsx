import { Alert, Button } from '@heroui/react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { settingsPasskeysQueryOptions } from '@/api/queries/auth/settings';
import { useAddPasskeyMutation } from '../../mutations/passkey/add-passkey.mutation';
import type { SettingsDialogProps } from '../../types';
import { Page } from '../../ui/Page';
import { EmptyRow, RowSkeleton } from '../../ui/Row';
import { Panel, Section } from '../../ui/Section';
import { PasskeyRow } from '../PasskeyRow';

type Props = Pick<SettingsDialogProps, 'onRemovePasskey'>;

export function PasskeysTab({ onRemovePasskey }: Props) {
  const { data: passkeys } = useQuery(settingsPasskeysQueryOptions);

  const addPasskey = useAddPasskeyMutation();

  return (
    <Page title="Passkeys" description="Sign in with your fingerprint, face or device PIN.">
      <Section
        title="Registered passkeys"
        description="Open a passkey to see its details."
        action={
          <Button
            size="sm"
            variant="outline"
            isDisabled={addPasskey.isPending}
            onPress={() => addPasskey.mutate()}
          >
            <Plus size={14} />
            Add passkey
          </Button>
        }
      >
        <Panel>
          {!passkeys ? (
            <RowSkeleton />
          ) : passkeys.items.length === 0 ? (
            <EmptyRow>No passkeys yet. Add one to sign in without a password.</EmptyRow>
          ) : (
            passkeys.items.map((passkey) => (
              <PasskeyRow
                key={passkey.id}
                passkey={passkey}
                activePasskey={passkeys.activePasskey}
                onRemove={onRemovePasskey}
              />
            ))
          )}
        </Panel>

        {passkeys?.items.length === 1 && (
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Only one passkey</Alert.Title>
              <Alert.Description>
                Add a backup so losing this device doesn’t lock you out.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )}
      </Section>
    </Page>
  );
}
