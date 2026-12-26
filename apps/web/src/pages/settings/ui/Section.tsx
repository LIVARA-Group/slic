import { Button } from '@heroui/react';
import type { ReactNode } from 'react';

/** Shared look for a grouped list of rows. Also used directly on <Form>. */
export const panelClass = 'divide-y divide-separator border-y border-separator';

const dangerPanelClass = 'divide-y divide-danger/20 border-y border-danger/30';

/** Grid for a label + field row inside a form panel. */
export const fieldClass = 'grid gap-x-8 gap-y-1.5 py-5 sm:grid-cols-[12rem_1fr] sm:items-center';

export function Panel({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  return <div className={tone === 'danger' ? dangerPanelClass : panelClass}>{children}</div>;
}

interface FormFooterProps {
  isDirty?: boolean;
  canSubmit?: boolean;
  isSubmitting?: boolean;
  saveLabel?: string;
  onReset?: () => void;
}

export function FormFooter({
  isDirty = false,
  canSubmit = false,
  isSubmitting = false,
  saveLabel = 'Save changes',
  onReset,
}: FormFooterProps) {
  return (
    <div className="flex justify-end gap-2 py-4">
      {onReset && (
        <Button
          type="button"
          variant="outline"
          isDisabled={!isDirty || isSubmitting}
          onPress={onReset}
        >
          Reset
        </Button>
      )}

      <Button
        type="submit"
        isDisabled={!canSubmit || !isDirty || isSubmitting}
        isPending={isSubmitting}
      >
        {saveLabel}
      </Button>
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
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}
