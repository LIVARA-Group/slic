import { Chip, Separator } from '@heroui/react';
import type { PasskeySchema } from '@repo/shared';
import { Calendar, ChevronDown, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { formatDateTime, formatDeviceType, formatTransport } from '../lib/format';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Detail } from '../ui/Detail';
import { ListRow } from '../ui/ListRow';

export function PasskeyRow({
  passkey,
  activePasskey,
  onRemove,
}: {
  passkey: PasskeySchema;
  activePasskey: string | null;
  onRemove?: (id: string) => void;
}) {
  const isActive = passkey.id === activePasskey;

  const deviceType = formatDeviceType(passkey.deviceType);

  return (
    <div className="grid gap-2">
      <ListRow
        icon={<Fingerprint size={18} />}
        title={passkey.name ?? 'Unnamed passkey'}
        subtitle={[
          deviceType,
          `Last used ${passkey.lastUsedAt ? formatDateTime(passkey.lastUsedAt) : 'Never'}`,
        ].join('\n')}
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
            onConfirm={() => onRemove?.(passkey.id)}
          />
        }
      />

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-xs text-muted transition-colors hover:bg-default/50">
          <span>Passkey details</span>
          <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
        </summary>

        <div className="grid gap-4 rounded-xl bg-default/40 p-4">
          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Fingerprint size={15} />
              Authenticator
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Detail label="Device type" value={deviceType} />
              <Detail
                label="Backup status"
                value={passkey.backedUp ? 'Backed up' : 'Not backed up'}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Chip size="sm" variant="soft" color={passkey.backedUp ? 'success' : 'warning'}>
                {passkey.backedUp ? 'Backed up' : 'Not backed up'}
              </Chip>

              <Chip size="sm" variant="soft">
                {passkey.deviceType === 'multiDevice'
                  ? 'Multi-device'
                  : passkey.deviceType === 'singleDevice'
                    ? 'Device-bound'
                    : 'Unknown type'}
              </Chip>
            </div>

            <div className="grid gap-2">
              <span className="text-xs text-muted">Supported transports</span>

              <div className="flex flex-wrap gap-2">
                {passkey.transports.length > 0 ? (
                  passkey.transports.map((transport) => (
                    <Chip key={transport} size="sm" variant="soft">
                      {formatTransport(transport)}
                    </Chip>
                  ))
                ) : (
                  <span className="text-sm text-muted">Not specified</span>
                )}
              </div>
            </div>
          </section>

          <Separator />

          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <KeyRound size={15} />
              Credential
            </div>

            <Detail
              label="Credential ID"
              value={
                passkey.credentialId.length > 24
                  ? `${passkey.credentialId.slice(0, 12)}...${passkey.credentialId.slice(-8)}`
                  : passkey.credentialId
              }
            />

            <Detail label="Signature counter" value={String(passkey.counter)} />

            <Detail label="Passkey ID" value={passkey.id} />
          </section>

          <Separator />

          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Calendar size={15} />
              Activity
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Detail label="Created" value={formatDateTime(passkey.createdAt)} />
              <Detail
                label="Last used"
                value={passkey.lastUsedAt ? formatDateTime(passkey.lastUsedAt) : 'Never'}
              />
              <Detail label="Last updated" value={formatDateTime(passkey.updatedAt)} />
            </div>
          </section>

          {isActive && (
            <>
              <Separator />
              <div className="flex items-center gap-2 text-xs text-success">
                <ShieldCheck size={14} />
                Associated with your current session
              </div>
            </>
          )}
        </div>
      </details>
    </div>
  );
}
