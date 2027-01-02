import { createFileRoute } from '@tanstack/react-router';
import { ConfirmVerificationPage } from '@/pages/verify/token';

export const Route = createFileRoute('/verify/$token')({
  component: VerifyTokenRoute,
});

function VerifyTokenRoute() {
  const { token } = Route.useParams();

  return <ConfirmVerificationPage token={token} />;
}
