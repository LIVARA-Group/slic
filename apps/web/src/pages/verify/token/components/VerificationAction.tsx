import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import type { VerificationStatusType } from '../lib/verification-status';

interface VerificationActionProps {
  status: VerificationStatusType;
  signedIn: boolean;
}

export function VerificationAction({ status, signedIn }: VerificationActionProps) {
  const signInLabel = status === 'success' ? 'Continue to sign in' : 'Back to sign in';

  return (
    <Link
      to={signedIn ? '/settings' : '/sign-in'}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90"
    >
      {signedIn ? 'Open settings' : signInLabel}
      <ArrowRight className="ml-auto size-4" />
    </Link>
  );
}
