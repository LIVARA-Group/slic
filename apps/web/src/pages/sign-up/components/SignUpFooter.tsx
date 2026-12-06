import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

export function SignUpFooter() {
  return (
    <p className="text-center text-sm text-muted">
      Already have an account?{' '}
      <Link
        to="/sign-in"
        className="inline-flex items-center gap-1 font-semibold text-foreground transition-colors hover:text-accent"
      >
        Sign in
        <ArrowRight className="size-3.5" />
      </Link>
    </p>
  );
}
