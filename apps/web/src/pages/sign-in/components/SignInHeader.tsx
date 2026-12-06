import { Fingerprint } from 'lucide-react';

export function SignInHeader() {
  return (
    <>
      <div className="flex size-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
        <Fingerprint className="size-6" strokeWidth={1.8} />
      </div>

      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back
        </h1>

        <p className="text-sm leading-relaxed text-muted">
          Your thoughts, ideas, and knowledge are waiting for you.
        </p>
      </div>
    </>
  );
}
