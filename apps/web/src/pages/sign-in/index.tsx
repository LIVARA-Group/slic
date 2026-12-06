import { Card, Separator } from '@heroui/react';
import { Link } from '@tanstack/react-router';
import { SignInForm } from './components/SignInForm';
import { useSignInMutation } from './mutations/sign-in.mutation';

export function SignInPage() {
  const { mutate, isPending } = useSignInMutation();

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 shadow-medium">
        <div className="flex flex-col gap-1 pb-4">
          <h1 className="text-xl font-bold tracking-tight">Welcome back</h1>
          <p className="text-sm text-foreground">
            Sign in securely with your passkey.
          </p>
        </div>

        <SignInForm mutate={mutate} isPending={isPending} />

        <Separator className="my-3" />

        <p className="text-center text-xs text-foreground">
          Don&apos;t have an account?{' '}
          <Link
            to="/sign-up"
            className="font-medium text-foreground hover:underline"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </main>
  );
}
