import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { SETTINGS_NAV } from '../lib/nav';

// TanStack Link sets aria-current="page" on the active route, so the styles hang off that.
// On md+ the list is plain text on a thin vertical line; the active item lights up its piece of the line.
const itemClass = [
  'flex items-center gap-3 py-3 text-sm outline-none transition-colors',
  'focus-visible:text-foreground',
  'md:-ml-px md:border-l md:border-transparent md:py-1.5 md:pl-4',
  'md:aria-[current=page]:border-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground',
].join(' ');

const normalTone = 'text-muted hover:text-foreground';
const dangerTone = 'text-danger md:aria-[current=page]:border-danger';

export function SettingsNav({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Settings" className={`min-h-0 flex-1 overflow-y-auto ${className}`}>
      <div className="flex flex-col gap-2 md:border-l md:border-separator">
        {SETTINGS_NAV.map((group) => (
          <section key={group.id} aria-labelledby={`settings-nav-${group.id}`}>
            <h2
              id={`settings-nav-${group.id}`}
              className="pb-1 pt-5 text-xs font-medium text-muted/60 md:pl-4"
            >
              {group.label}
            </h2>

            <ul className="divide-y divide-separator md:divide-y-0">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isDanger = item.tone === 'danger';

                return (
                  <li key={item.id}>
                    <Link
                      to={item.to}
                      className={`${itemClass} ${isDanger ? dangerTone : normalTone}`}
                    >
                      <Icon size={18} aria-hidden="true" className="md:hidden" />
                      {item.label}
                      <ChevronRight
                        size={16}
                        aria-hidden="true"
                        className="ml-auto opacity-50 md:hidden"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
