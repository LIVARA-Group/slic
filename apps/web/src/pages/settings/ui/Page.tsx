import type { ReactNode } from 'react';

interface Props {
  title: string;
  description: string;
  children: ReactNode;
}

export function Page({ title, description, children }: Props) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-8 transition-opacity duration-300 starting:opacity-0">
      <header>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </header>

      {children}
    </div>
  );
}
