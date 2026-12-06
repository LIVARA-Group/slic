import { toast } from '@heroui/react';
import { useEffect, useRef } from 'react';
import { ApiError } from '@/api/api-error';
import { useConfirmVerificationMutation } from '../mutations/confirm-verification.mutation';

export function useAutoConfirmVerification(token: string) {
  const mutation = useConfirmVerificationMutation(token);
  const executedToken = useRef<string | null>(null);

  useEffect(() => {
    if (executedToken.current === token) return;

    executedToken.current = token;

    toast.promise(mutation.mutateAsync(), {
      loading: 'Verifying your email...',
      success: 'Your email address has been confirmed.',
      error: (error) =>
        error instanceof ApiError
          ? error.message
          : 'Failed to confirm email address.',
    });
  }, [token, mutation.mutateAsync]);

  return mutation;
}
