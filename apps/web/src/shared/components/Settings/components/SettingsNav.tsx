import { Avatar } from '@heroui/react';
import { SETTINGS_NAV, type TabId } from '../lib/nav';
import type { SettingsDialogProps } from '../types';

interface Props {
  user: SettingsDialogProps['user'];
  active: TabId;
  onSelect: (id: TabId) => void;
  className?: string;
}

const itemClass = [
  'group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors',
  'focus-visible:ring-2 focus-visible:ring-focus',
  // accent bar on the active item
  'before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-accent before:opacity-0',
  'aria-[current=page]:before:opacity-100 aria-[current=page]:font-medium',
].join(' ');

const normalTone =
  'text-foreground/75 hover:bg-default/60 hover:text-foreground aria-[current=page]:bg-default aria-[current=page]:text-foreground';
const dangerTone =
  'text-danger hover:bg-danger/10 aria-[current=page]:bg-danger/10';

export function SettingsNav({ user, active, onSelect, className = '' }: Props) {
  return (
    <aside
      className={`min-h-0 w-full shrink-0 flex-col border-separator bg-default/30 md:w-64 md:border-r ${className}`}
    >
      {/* Who is being configured. Right padding clears the close button on mobile. */}
      <div className="flex items-center gap-3 border-b border-separator py-4 pl-4 pr-14 md:p-5">
        <Avatar>
          <Avatar.Fallback>{user.username.charAt(0).toUpperCase()}</Avatar.Fallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">@{user.username}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          {!user.emailVerified && <p className="text-xs text-warning">Email not verified</p>}
        </div>
      </div>

      <nav aria-label="Settings" className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="flex flex-col gap-5">
          {SETTINGS_NAV.map((group) => (
            <div key={group.id} role="group" aria-labelledby={`settings-nav-${group.id}`}>
              <p
                id={`settings-nav-${group.id}`}
                className="px-3 pb-1.5 text-xs font-medium text-muted"
              >
                {group.label}
              </p>
              <ul className="grid gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isDanger = item.tone === 'danger';

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={active === item.id ? 'page' : undefined}
                        onClick={() => onSelect(item.id)}
                        className={`${itemClass} ${isDanger ? dangerTone : normalTone}`}
                      >
                        <Icon
                          size={16}
                          aria-hidden="true"
                          className={
                            isDanger ? '' : 'text-muted group-aria-[current=page]:text-accent'
                          }
                        />
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </aside>
  );
}
