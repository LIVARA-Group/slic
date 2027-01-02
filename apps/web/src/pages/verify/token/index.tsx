import { ApiError } from '@/api/api-error';
import { useAuth } from '@/features/auth/useAuth';
import { AuthCard } from '@/shared/ui/auth/AuthCard';
import { AuthLayout } from '@/shared/ui/auth/AuthLayout';
import { VerificationAction } from './components/VerificationAction';
import { VerificationStatus } from './components/VerificationStatus';
import { useAutoConfirmVerification } from './hooks/useAutoConfirmVerification';
import type { VerificationStatusType } from './lib/verification-status';

interface Props {
  token: string;
}

export function ConfirmVerificationPage({ token }: Props) {
  const { user } = useAuth();

  const { isSuccess, isError, error } = useAutoConfirmVerification(token);

  const status: VerificationStatusType = isSuccess ? 'success' : isError ? 'error' : 'pending';

  const errorMessage =
    error instanceof ApiError
      ? error.message
      : 'Your verification link may have expired or already been used.';

  return (
    <AuthLayout>
      <AuthCard>
        <div className="flex flex-col gap-5">
          <VerificationStatus status={status} errorMessage={errorMessage} />

          {status !== 'pending' && <VerificationAction status={status} signedIn={!!user} />}
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
