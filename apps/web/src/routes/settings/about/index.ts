import { createFileRoute } from '@tanstack/react-router';
import { AboutPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/about/')({
  component: AboutPage,
});
