import type { ReactNode } from 'react';

interface Props {
  title: string;
  description: string;
  children: ReactNode;
}

export function Page({ title, description, children }: Props) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </header>
      {children}
    </div>
  );
}
