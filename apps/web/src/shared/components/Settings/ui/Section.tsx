import { Button } from '@heroui/react';
import type { ReactNode } from 'react';

/** Shared look for a grouped list of rows. Also used directly on <Form>. */
export const panelClass =
  'divide-y divide-separator overflow-hidden rounded-2xl border border-separator bg-default/20';

const dangerPanelClass =
  'divide-y divide-danger/20 overflow-hidden rounded-2xl border border-danger/30 bg-danger/5';

/** Grid for a label + field row inside a form panel. */
export const fieldClass = 'grid gap-x-6 gap-y-1.5 p-4 sm:grid-cols-[11rem_1fr] sm:items-center';

export function Panel({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  return <div className={tone === 'danger' ? dangerPanelClass : panelClass}>{children}</div>;
}

export function FormFooter({ saveLabel = 'Save changes' }: { saveLabel?: string }) {
  return (
    <div className="flex justify-end gap-2 bg-default/30 px-4 py-3">
      <Button type="reset" variant="tertiary">
        Reset
      </Button>
      <Button type="submit">{saveLabel}</Button>
    </div>
  );
}

interface SectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function Section({ title, description, action, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}
