import { Button } from '@heroui/react';
import { BellRing } from 'lucide-react';
import { useState } from 'react';

type Permission = NotificationPermission | 'unsupported';

function readPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

/** Asks for browser push permission. Disappears once the browser has an answer. */
export function PushPermissionBanner() {
  const [permission, setPermission] = useState<Permission>(readPermission);
  const [dismissed, setDismissed] = useState(false);

  if (permission !== 'default' || dismissed) return null;

  async function allow() {
    setPermission(await Notification.requestPermission());
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-separator bg-default/30 p-4 sm:flex-row sm:items-center">
      <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
        <BellRing size={18} aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Please allow permission for push notifications</p>
        <p className="mt-0.5 text-sm text-muted">
          Get real-time updates right in your browser. Enable push notifications to stay informed.
        </p>
      </div>

      <div className="flex shrink-0 gap-2">
        <Button size="sm" variant="tertiary" onPress={() => setDismissed(true)}>
          Dismiss
        </Button>
        <Button size="sm" onPress={allow}>
          Allow notifications
        </Button>
      </div>
    </div>
  );
}
