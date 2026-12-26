import { createFileRoute } from '@tanstack/react-router';
import { ProfilePage } from '@/pages/settings';

export const Route = createFileRoute('/settings/profile/')({
  component: ProfilePage,
});
