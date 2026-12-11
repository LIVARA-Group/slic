import type { ReactNode } from 'react';

type ListRowProps = {
  icon: ReactNode;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  trailing?: ReactNode;
};

export function ListRow({ icon, title, subtitle, badge, trailing }: ListRowProps) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-default text-muted">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{title}</p>
          {badge}
        </div>
        <p className="truncate text-xs text-muted">{subtitle}</p>
      </div>
      {trailing}
    </div>
  );
}
