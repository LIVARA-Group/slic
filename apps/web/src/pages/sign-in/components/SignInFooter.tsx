import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

export function SignInFooter() {
  return (
    <p className="text-center text-sm text-muted">
      New to SLIC?{' '}
      <Link
        to="/sign-up"
        className="inline-flex items-center gap-1 font-semibold text-foreground transition-colors hover:text-accent"
      >
        Create an account
        <ArrowRight className="size-3.5" />
      </Link>
    </p>
  );
}
