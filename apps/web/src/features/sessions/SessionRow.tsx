import { Chip } from '@heroui/react';
import type { SessionSchema } from '@repo/shared';
import { formatDateTime } from '@/pages/settings/lib/format';
import { ConfirmButton } from '@/pages/settings/ui/ConfirmButton';
import { Detail, DetailGroup, DetailList } from '@/pages/settings/ui/Detail';
import { DeviceIcon } from '@/pages/settings/ui/DeviceIcon';
import { ExpandableRow } from '@/pages/settings/ui/ExpandableRow';
import { mapSession } from '@/pages/settings/utils/session.utils';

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
    <ExpandableRow
      icon={<DeviceIcon device={item.device} />}
      title={item.name}
      meta={[`${item.countryFlag} ${item.location}`, item.ipAddress, `Active ${item.lastActive}`]}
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
    >
      <DetailList>
        <DetailGroup title="Device and connection">
          <Detail label="Device" value={item.name} />
          <Detail label="IP address" value={session.ipAddress ?? 'Unknown'} />
          <Detail label="Location" value={location || 'Unknown'} />
          <Detail label="Country code" value={session.location?.countryCode ?? 'Unknown'} />
          <Detail wide label="User agent" value={session.userAgent ?? 'Unknown'} />
        </DetailGroup>

        <DetailGroup title="Authentication">
          <Detail
            label="Session type"
            value={session.type === 'recovery' ? 'Recovery' : 'Authenticated'}
          />
          <Detail
            label="Passkey"
            value={session.passkeyId ? 'Passkey associated' : 'Not associated'}
          />
          {session.passkeyId && <Detail wide mono label="Passkey ID" value={session.passkeyId} />}
        </DetailGroup>

        <DetailGroup title="Activity">
          <Detail label="Created" value={formatDateTime(session.createdAt)} />
          <Detail label="Last activity" value={formatDateTime(session.updatedAt)} />
          <Detail label="Expires" value={formatDateTime(session.expiresAt)} />
          <Detail
            label="Revoked"
            value={session.revokedAt ? formatDateTime(session.revokedAt) : '—'}
          />
          <Detail wide mono label="Session ID" value={session.id} />
        </DetailGroup>
      </DetailList>
    </ExpandableRow>
  );
}
