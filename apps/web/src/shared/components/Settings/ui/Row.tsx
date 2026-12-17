import { Skeleton } from '@heroui/react';
import type { ReactNode } from 'react';

export interface RowIdentityProps {
  icon: ReactNode;
  title: string;
  /** Short facts shown under the title. Each one wraps as a unit on small screens. */
  meta?: string[];
  badge?: ReactNode;
}

export function RowIdentity({ icon, title, meta, badge }: RowIdentityProps) {
  return (
    <>
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-default text-foreground/70">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{title}</p>
          {badge}
        </div>
        {meta && meta.length > 0 && (
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
            {meta.map((item, index) => (
              <span key={`${index}-${item}`}>{item}</span>
            ))}
          </p>
        )}
      </div>
    </>
  );
}

interface RowProps extends RowIdentityProps {
  trailing?: ReactNode;
}

/** A simple, non-expandable row for use inside a <Panel>. */
export function Row({ trailing, ...identity }: RowProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <RowIdentity {...identity} />
      {trailing}
    </div>
  );
}

export function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <Skeleton className="size-10 shrink-0 rounded-xl" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-3.5 w-32 rounded" />
        <Skeleton className="h-3 w-48 max-w-full rounded" />
      </div>
    </div>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted">{children}</p>;
}
