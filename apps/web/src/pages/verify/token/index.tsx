import { toast } from '@heroui/react';
import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ApiError } from '@/api/api-error';
import { useConfirmVerificationMutation } from './mutations/confirm-verification.mutation';

interface Props {
  token: string;
}

export function ConfirmVerificationPage({ token }: Props) {
  const { mutateAsync, isSuccess } = useConfirmVerificationMutation(token);
  const executed = useRef(false);

  useEffect(() => {
    if (executed.current) return;

    executed.current = true;

    toast.promise(mutateAsync(), {
      loading: 'Verifying your email...',
      success: 'Your email address has been confirmed.',
      error: (error) =>
        error instanceof ApiError ? error.message : 'Failed to confirm email address.',
    });
  }, [mutateAsync]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      {isSuccess && (
        <div className="space-y-4 text-center">
          <Check className="mx-auto size-10 text-success" />

          <h1 className="text-2xl font-semibold">Email verified</h1>

          <p className="text-sm text-default-500">
            Your email has been verified. You can close this window.
          </p>
        </div>
      )}
    </main>
  );
}
