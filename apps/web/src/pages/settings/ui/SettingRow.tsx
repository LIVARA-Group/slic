import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingRowProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

/** Label on the left, control on the right. */
export function SettingRow({ title, description, children }: SettingRowProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

interface NativeSelectProps {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChange?: (value: string) => void;
}

/** Native <select> so it works with any HeroUI version. Swap for HeroUI Select when you want. */
export function NativeSelect({ label, options, value, onChange }: NativeSelectProps) {
  return (
    <div className="relative w-44 sm:w-56">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        className="h-10 w-full appearance-none rounded-xl border border-separator bg-default pl-3 pr-9 text-sm outline-none transition-colors hover:bg-default/70 focus-visible:ring-2 focus-visible:ring-focus"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
