import type { ReactNode } from 'react';

/** Stack of <DetailGroup>s, separated by hairlines. */
export function DetailList({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-5 [&>section:not(:first-child)]:border-t [&>section:not(:first-child)]:border-separator [&>section:not(:first-child)]:pt-5">
      {children}
    </div>
  );
}

export function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h4 className="text-xs font-semibold">{title}</h4>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3">{children}</dl>
    </section>
  );
}

interface DetailProps {
  label: string;
  value: ReactNode;
  /** Span both columns. */
  wide?: boolean;
  /** For IDs and other machine values. */
  mono?: boolean;
}

export function Detail({ label, value, wide, mono }: DetailProps) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 break-all ${mono ? 'font-mono text-xs' : 'text-sm font-medium'}`}>
        {value}
      </dd>
    </div>
  );
}
