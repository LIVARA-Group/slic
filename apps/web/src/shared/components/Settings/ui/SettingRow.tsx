import { Switch } from '@heroui/react';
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
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

interface SettingSwitchProps {
  title: string;
  description?: string;
  defaultSelected?: boolean;
}

/** Mock toggle: uncontrolled for now. Switch to isSelected/onChange when you wire it. */
export function SettingSwitch({ title, description, defaultSelected }: SettingSwitchProps) {
  return (
    <SettingRow title={title} description={description}>
      <Switch aria-label={title} defaultSelected={defaultSelected}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
    </SettingRow>
  );
}

interface NativeSelectProps {
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
}

/** Native <select> so it works with any HeroUI version. Swap for HeroUI Select when you want. */
export function NativeSelect({ label, options, defaultValue }: NativeSelectProps) {
  return (
    <div className="relative w-44 sm:w-56">
      <select
        aria-label={label}
        defaultValue={defaultValue}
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
