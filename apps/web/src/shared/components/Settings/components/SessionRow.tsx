import { Chip, Separator } from '@heroui/react';
import type { SessionSchema } from '@repo/shared';
import { ChevronDown, Clock, Fingerprint, Laptop, ShieldCheck } from 'lucide-react';
import { formatDateTime } from '../lib/format';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Detail } from '../ui/Detail';
import { DeviceIcon } from '../ui/DeviceIcon';
import { ListRow } from '../ui/ListRow';
import { mapSession } from '../utils/session.utils';

export function SessionRow({
  session,
  currentSession,
  onRevoke,
}: {
  session: SessionSchema;
  currentSession: string | null;
  onRevoke?: () => void;
}) {
  const item = mapSession(session, currentSession);

  const isRevoked = session.revokedAt !== null;
  const isExpired = new Date(session.expiresAt).getTime() <= Date.now();

  const status = item.current
    ? 'Current'
    : isRevoked
      ? 'Revoked'
      : isExpired
        ? 'Expired'
        : 'Active';

  const statusColor =
    item.current || status === 'Active' ? 'success' : isRevoked ? 'danger' : 'warning';

  const location = [session.location?.city, session.location?.country].filter(Boolean).join(', ');

  return (
    <div className="grid gap-2">
      <ListRow
        icon={<DeviceIcon device={item.device} />}
        title={item.name}
        subtitle={[
          `${item.countryFlag} ${item.location}`,
          item.ipAddress,
          `Last active ${item.lastActive}`,
        ].join('\n')}
        badge={
          <Chip size="sm" variant="soft" color={statusColor}>
            {item.current ? 'This device' : status}
          </Chip>
        }
        trailing={
          !item.current && !isRevoked && !isExpired ? (
            <ConfirmButton
              label="Sign out"
              title={`Sign out ${item.name}?`}
              description="This device will be signed out right away."
              confirmLabel="Sign out"
              onConfirm={() => onRevoke?.()}
            />
          ) : undefined
        }
      />

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-xs text-muted transition-colors hover:bg-default/50">
          <span>Session details</span>
          <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
        </summary>

        <div className="grid gap-4 rounded-xl bg-default/40 p-4">
          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Laptop size={15} />
              Device & connection
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Detail label="Device" value={item.name} />
              <Detail label="IP address" value={session.ipAddress ?? 'Unknown'} />
              <Detail label="Location" value={location || 'Unknown'} />
              <Detail label="Country code" value={session.location?.countryCode ?? 'Unknown'} />
            </div>

            <Detail label="User agent" value={session.userAgent ?? 'Unknown'} />
          </section>

          <Separator />

          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck size={15} />
              Authentication
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Detail
                label="Session type"
                value={session.type === 'recovery' ? 'Recovery' : 'Authenticated'}
              />
              <Detail
                label="Passkey"
                value={session.passkeyId ? 'Passkey associated' : 'Not associated'}
              />
            </div>

            {session.passkeyId && <Detail label="Passkey ID" value={session.passkeyId} />}
          </section>

          <Separator />

          <section className="grid gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Clock size={15} />
              Session activity
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Detail label="Created" value={formatDateTime(session.createdAt)} />
              <Detail label="Last activity" value={formatDateTime(session.updatedAt)} />
              <Detail label="Expires" value={formatDateTime(session.expiresAt)} />
              <Detail
                label="Revoked"
                value={session.revokedAt ? formatDateTime(session.revokedAt) : '—'}
              />
            </div>
          </section>

          <Separator />

          <div className="flex items-center gap-2 text-xs text-muted">
            <Fingerprint size={14} />
            <span className="shrink-0">Session ID</span>
            <span className="break-all font-mono">{session.id}</span>
          </div>
        </div>
      </details>
    </div>
  );
}
