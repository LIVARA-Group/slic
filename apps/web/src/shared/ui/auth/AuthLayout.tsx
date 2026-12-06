import type { ReactNode } from 'react';
import { AuthBackground } from './AuthBackground';
import { AuthFooter } from './AuthFooter';

interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 py-12">
      <AuthBackground />

      <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center gap-8">
        {children}

        <AuthFooter />
      </div>
    </main>
  );
}
