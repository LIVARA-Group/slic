import { createFileRoute, redirect } from '@tanstack/react-router';
import { validateVerifyTokenQueryOptions } from '@/api/queries/auth/email-verification';
import { ConfirmVerificationPage } from '@/pages/verify/token';
import { queryClient } from '@/shared/lib/query-client';

export const Route = createFileRoute('/verify/$token')({
  beforeLoad: async ({ params }) => {
    try {
      await queryClient.fetchQuery(validateVerifyTokenQueryOptions(params.token));
    } catch {
      throw redirect({
        to: '/',
      });
    }
  },
  component: VerifyTokenRoute,
});

function VerifyTokenRoute() {
  const { token } = Route.useParams();

  return <ConfirmVerificationPage token={token} />;
}
