import { Switch } from '@heroui/react';
import { Mail, Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { PushPermissionBanner } from '../components/PushPermissionBanner';
import { useSettingsUser } from '../hooks/useSettingsUser';
import { Page } from '../ui/Page';

const CHANNELS = [
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'desktop', label: 'Desktop', icon: Monitor },
  { id: 'mobile', label: 'Mobile', icon: Smartphone },
] as const;

type Channel = (typeof CHANNELS)[number]['id'];

const GROUPS: {
  label: string;
  items: { id: string; label: string; on: Channel[] }[];
}[] = [
  {
    label: 'Security',
    items: [
      { id: 'sign-in', label: 'New sign-in to my account', on: ['email', 'desktop', 'mobile'] },
      { id: 'passkeys', label: 'A passkey is added or removed', on: ['email', 'desktop'] },
      { id: 'recovery', label: 'My recovery phrase is used', on: ['email', 'desktop', 'mobile'] },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'profile', label: 'My profile or email changes', on: ['email'] },
      { id: 'summary', label: 'Weekly summary', on: [] },
    ],
  },
  {
    label: 'Product',
    items: [{ id: 'news', label: 'New features and tips', on: [] }],
  },
];

const ALL_ROWS = GROUPS.flatMap((group) => group.items);
const key = (rowId: string, channel: Channel) => `${rowId}:${channel}`;

// Same grid for the header and every row so the switches line up under their column.
const gridClass =
  'grid grid-cols-[minmax(0,1fr)_repeat(3,4rem)] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,9rem)] lg:grid-cols-[minmax(0,1fr)_repeat(3,12rem)]';

// TODO(mock): not saved anywhere yet.
export function NotificationsPage() {
  const user = useSettingsUser();
  const [enabled, setEnabled] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      ALL_ROWS.flatMap((row) => CHANNELS.map((c) => [key(row.id, c.id), row.on.includes(c.id)])),
    ),
  );

  const set = (rowId: string, channel: Channel, value: boolean) =>
    setEnabled((prev) => ({ ...prev, [key(rowId, channel)]: value }));

  const anyOn = (channel: Channel) => ALL_ROWS.some((row) => enabled[key(row.id, channel)]);

  // One click turns a whole column off; if it is already off, it turns the column on.
  const toggleAll = (channel: Channel) => {
    const next = !anyOn(channel);
    setEnabled((prev) => ({
      ...prev,
      ...Object.fromEntries(ALL_ROWS.map((row) => [key(row.id, channel), next])),
    }));
  };

  return (
    <Page title="Notifications" description="Manage when and how you receive notifications.">
      <PushPermissionBanner />

      <div>
        {/* Column headers */}
        <div className={`${gridClass} pb-6`}>
          <span />
          {CHANNELS.map(({ id, label, icon: Icon }) => (
            <div key={id} className="flex min-w-0 flex-col gap-1">
              <Icon size={16} aria-hidden="true" className="text-muted" />
              <p className="text-sm font-semibold">{label}</p>
              {id === 'email' ? (
                <p className="hidden truncate text-xs text-muted sm:block">{user.email}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleAll(id)}
                  className="hidden w-fit text-xs text-muted underline underline-offset-2 outline-none hover:text-foreground focus-visible:text-foreground sm:block"
                >
                  {anyOn(id) ? `Disable all ${id}` : `Enable all ${id}`}
                </button>
              )}
            </div>
          ))}
        </div>

        {GROUPS.map((group) => (
          <section key={group.label} className="pt-6">
            <h3 className="pb-3 text-sm font-semibold">{group.label}</h3>

            <div className="divide-y divide-separator border-y border-separator">
              {group.items.map((row) => (
                <div key={row.id} className={`${gridClass} py-4`}>
                  <p className="min-w-0 text-sm text-muted">{row.label}</p>

                  {CHANNELS.map(({ id, label }) => (
                    <div key={id}>
                      <Switch
                        aria-label={`${row.label}: ${label}`}
                        isSelected={enabled[key(row.id, id)]}
                        onChange={(value) => set(row.id, id, value)}
                      >
                        <Switch.Content>
                          <Switch.Control>
                            <Switch.Thumb />
                          </Switch.Control>
                        </Switch.Content>
                      </Switch>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
