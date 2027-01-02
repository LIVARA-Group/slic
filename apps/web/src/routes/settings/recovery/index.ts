import { createFileRoute } from '@tanstack/react-router';
import { RecoveryPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/recovery/')({
  component: RecoveryPage,
});
