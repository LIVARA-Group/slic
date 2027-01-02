import { useQuery } from '@tanstack/react-query';
import { settingsSessionsQueryOptions } from '@/features/settings-queries';
import { SessionRow } from '@/features/sessions/SessionRow';
import { useRevokeAllSessionMutation } from '@/features/sessions/api/revoke-all-sessions.mutation';
import { useRevokeSessionMutation } from '@/features/sessions/api/revoke-session.mutation';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Page } from '../ui/Page';
import { EmptyRow, RowSkeleton } from '../ui/Row';
import { Panel, Section } from '../ui/Section';
import { hasOtherSessions } from '../utils/session.utils';

export function SessionsPage() {
  const { data: sessions } = useQuery(settingsSessionsQueryOptions);

  const revokeAllSessions = useRevokeAllSessionMutation();
  const revokeSession = useRevokeSessionMutation();

  return (
    <Page title="Sessions" description="Where you’re signed in, and where you have been.">
      <Section
        title="Signed-in devices"
        description="Sign out of any device you don’t recognize."
        action={
          hasOtherSessions(sessions) ? (
            <ConfirmButton
              label="Sign out all"
              title="Sign out all devices?"
              description="Every device will be signed out right away."
              confirmLabel="Sign out"
              variant="outline"
              onConfirm={() => revokeAllSessions.mutate()}
              isPending={revokeAllSessions.isPending}
            />
          ) : undefined
        }
      >
        <Panel>
          {!sessions ? (
            <RowSkeleton />
          ) : sessions.items.length === 0 ? (
            <EmptyRow>No active sessions.</EmptyRow>
          ) : (
            sessions.items.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                currentSession={sessions.currentSession}
                onRevoke={() => revokeSession.mutate(session.id)}
              />
            ))
          )}
        </Panel>
      </Section>

      {!!sessions?.history.length && (
        <Section title="Session history" description="Earlier sign-ins that have ended.">
          <Panel>
            {sessions.history.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                currentSession={sessions.currentSession}
              />
            ))}
          </Panel>
        </Section>
      )}
    </Page>
  );
}
