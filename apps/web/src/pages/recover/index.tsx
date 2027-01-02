import { Button, Input, Label, TextArea, TextField } from '@heroui/react';
import { recoverAccountRequestSchema } from '@repo/shared';
import { Link } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { useRecoverAccountMutation } from '@/features/recovery/api/recover-account.mutation';
import { AuthCard } from '@/shared/ui/auth/AuthCard';
import { AuthLayout } from '@/shared/ui/auth/AuthLayout';

export function RecoverPage() {
  const [username, setUsername] = useState('');
  const [phrase, setPhrase] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);
  const recover = useRecoverAccountMutation();

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = recoverAccountRequestSchema.safeParse({ username, phrase });
    setInvalid(parsed.success ? null : (parsed.error.issues[0]?.message ?? 'Invalid input'));
    if (parsed.success) recover.mutate(parsed.data);
  }

  return (
    <AuthLayout>
      <AuthCard>
        <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">Recover your account</h1>
            <p className="text-sm text-muted">
              You will create a new passkey. All old passkeys and sessions will be removed.
            </p>
          </div>

          <TextField value={username} onChange={setUsername}>
            <Label>Username</Label>
            <Input autoComplete="username" />
          </TextField>

          <TextField value={phrase} onChange={setPhrase}>
            <Label>Recovery phrase (12 words)</Label>
            <TextArea rows={3} autoComplete="off" spellCheck="false" autoCapitalize="none" />
          </TextField>

          {invalid && (
            <p role="alert" className="text-sm text-danger">
              {invalid}
            </p>
          )}

          <Button type="submit" variant="primary" isPending={recover.isPending}>
            Recover account
          </Button>

          <Link to="/sign-in" className="text-center text-sm text-muted hover:text-accent">
            Back to sign in
          </Link>
        </form>
      </AuthCard>
    </AuthLayout>
  );
}
