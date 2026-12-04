import { Button } from '@heroui/react';
import { Link } from '@tanstack/react-router';
import { KeyRoundIcon } from 'lucide-react';

export function SignUpSuccess() {
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      <div className="rounded-full bg-success-50 p-3 text-success">
        <KeyRoundIcon className="size-8" />
      </div>

      <div>
        <h2 className="font-semibold text-foreground">Passkey registered!</h2>
        <p className="mt-1 text-sm text-muted">
          Your account is ready. You can now use your device biometrics to sign in.
        </p>
      </div>

      <Link to="/dashboard">
        <Button variant="primary" className="mt-2 w-full">
          Go to dashboard
        </Button>
      </Link>
    </div>
  );
}
