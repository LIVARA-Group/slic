import { createFileRoute } from '@tanstack/react-router';
import { DangerPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/danger/')({
  component: DangerPage,
});
