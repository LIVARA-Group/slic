import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { RowIdentity, type RowIdentityProps } from './Row';

interface Props extends RowIdentityProps {
  /** Actions that stay clickable without toggling the row (e.g. Remove). */
  trailing?: ReactNode;
  children: ReactNode;
}

/** Row whose identity area toggles a details panel; `trailing` sits outside the toggle. */
export function ExpandableRow({ trailing, children, ...identity }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-3 py-4 pl-0 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <RowIdentity {...identity} />
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
        {trailing}
      </div>

      {open && (
        <div id={panelId} className="border-t border-separator py-6">
          {children}
        </div>
      )}
    </div>
  );
}
