import { Card, Separator } from '@heroui/react';

import { Link } from '@tanstack/react-router';
import { SignUpForm } from './components/SignUpForm';
// import { SignUpSuccess } from './components/SignUpSuccess';
import { useSignUpMutation } from './mutations/sign-up.mutation';

export function SignUpPage() {
  const { mutate, isPending } = useSignUpMutation();

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 shadow-medium">
        <div className="flex flex-col gap-1 pb-4">
          <h1 className="text-xl font-bold tracking-tight">Create your account</h1>
          <p className="text-sm text-foreground">
            Fast, secure signup with biometric or device passkeys.
          </p>
        </div>

        {/*{isSuccess ? <SignUpSuccess /> : <SignUpForm mutate={mutate} isPending={isPending} />}*/}
        <SignUpForm mutate={mutate} isPending={isPending} />

        <Separator className="my-3" />

        <p className="text-center text-xs text-foreground">
          Already have an account?{' '}
          <Link to="/" className="font-medium text-foreground hover:underline">
            Log in
          </Link>
        </p>
      </Card>
    </main>
  );
}
