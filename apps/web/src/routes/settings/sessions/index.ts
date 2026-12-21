import { createFileRoute } from '@tanstack/react-router';
import { SessionsPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/sessions/')({
  component: SessionsPage,
});
