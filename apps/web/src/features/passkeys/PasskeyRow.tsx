import { RenamePasskeyForm } from '@/features/passkeys/RenamePasskeyForm';
import { Chip } from '@heroui/react';
import type { PasskeySchema } from '@repo/shared';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { formatDateTime, formatDeviceType, formatTransport } from '@/pages/settings/lib/format';
import { useRemovePasskeyMutation } from '@/features/passkeys/api/remove-passkey.mutation';
import { ConfirmButton } from '@/pages/settings/ui/ConfirmButton';
import { Detail, DetailGroup, DetailList } from '@/pages/settings/ui/Detail';
import { ExpandableRow } from '@/pages/settings/ui/ExpandableRow';

function shortenId(value: string) {
  return value.length > 24 ? `${value.slice(0, 12)}...${value.slice(-8)}` : value;
}

interface Props {
  passkey: PasskeySchema;
  activePasskey: string | null;
}

export function PasskeyRow({ passkey, activePasskey }: Props) {
  const { mutate, isPending } = useRemovePasskeyMutation();

  const isActive = passkey.id === activePasskey;
  const deviceType = formatDeviceType(passkey.deviceType);
  const lastUsed = passkey.lastUsedAt ? formatDateTime(passkey.lastUsedAt) : 'Never';

  return (
    <ExpandableRow
      icon={<Fingerprint size={18} />}
      title={passkey.name ?? 'Unnamed passkey'}
      meta={[deviceType, `Last used ${lastUsed}`]}
      badge={
        isActive ? (
          <Chip size="sm" variant="soft" color="success">
            Current
          </Chip>
        ) : undefined
      }
      trailing={
        <ConfirmButton
          label="Remove"
          title={`Remove ${passkey.name ?? 'passkey'}?`}
          description="This passkey will no longer be able to authenticate your account."
          confirmLabel="Remove passkey"
          onConfirm={() =>
            mutate({
              id: passkey.id,
            })
          }
          isPending={isPending}
        />
      }
    >
      <DetailList>
        <RenamePasskeyForm id={passkey.id} currentName={passkey.name ?? ''} />

        <DetailGroup title="Authenticator">
          <Detail label="Device type" value={deviceType} />
          <Detail
            label="Backup status"
            value={
              <Chip size="sm" variant="soft" color={passkey.backedUp ? 'success' : 'warning'}>
                {passkey.backedUp ? 'Backed up' : 'Not backed up'}
              </Chip>
            }
          />
          <Detail
            wide
            label="Transports"
            value={
              passkey.transports.length > 0 ? (
                <span className="flex flex-wrap gap-1.5">
                  {passkey.transports.map((transport) => (
                    <Chip key={transport} size="sm" variant="soft">
                      {formatTransport(transport)}
                    </Chip>
                  ))}
                </span>
              ) : (
                <span className="font-normal text-muted">Not specified</span>
              )
            }
          />
        </DetailGroup>

        <DetailGroup title="Credential">
          <Detail wide mono label="Credential ID" value={shortenId(passkey.credentialId)} />
          <Detail label="Signature counter" value={String(passkey.counter)} />
          <Detail mono label="Passkey ID" value={passkey.id} />
        </DetailGroup>

        <DetailGroup title="Activity">
          <Detail label="Created" value={formatDateTime(passkey.createdAt)} />
          <Detail label="Last used" value={lastUsed} />
          <Detail label="Last updated" value={formatDateTime(passkey.updatedAt)} />
        </DetailGroup>

        {isActive && (
          <section className="flex items-center gap-2 text-xs text-success">
            <ShieldCheck size={14} />
            Associated with your current session
          </section>
        )}
      </DetailList>
    </ExpandableRow>
  );
}
