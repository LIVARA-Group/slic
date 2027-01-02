import { Avatar } from '@heroui/react';
import { useSettingsUser } from '../hooks/useSettingsUser';

export function SettingsProfileCard() {
  const user = useSettingsUser();

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-separator bg-surface p-3">
      <Avatar>
        <Avatar.Fallback>{user.username.charAt(0).toUpperCase()}</Avatar.Fallback>
      </Avatar>

      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">@{user.username}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
      </div>
    </div>
  );
}
