import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import type { VerificationStatusType } from '../lib/verification-status';

interface VerificationActionProps {
  status: VerificationStatusType;
}

export function VerificationAction({ status }: VerificationActionProps) {
  return (
    <Link
      to="/sign-in"
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90"
    >
      {status === 'success' ? 'Continue to sign in' : 'Back to sign in'}
      <ArrowRight className="ml-auto size-4" />
    </Link>
  );
}
