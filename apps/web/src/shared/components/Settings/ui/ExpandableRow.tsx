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
      {/* hover lives on the whole row so the highlight never stops short of the action button */}
      <div className="flex items-center gap-1 pr-4 transition-colors hover:bg-default/40">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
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
        <div id={panelId} className="border-t border-separator bg-default/30 px-4 py-5">
          {children}
        </div>
      )}
    </div>
  );
}
