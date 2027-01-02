import { createFileRoute } from '@tanstack/react-router';
import { PasskeysPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/passkeys/')({
  component: PasskeysPage,
});
