import { UserPlus } from 'lucide-react';

export function SignUpHeader() {
  return (
    <>
      <div className="flex size-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
        <UserPlus className="size-6" strokeWidth={1.8} />
      </div>

      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          Create your account
        </h1>

        <p className="text-sm leading-relaxed text-muted">
          Start organizing your thoughts and building your second brain.
        </p>
      </div>
    </>
  );
}
