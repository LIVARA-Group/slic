import { createFileRoute } from '@tanstack/react-router';
import { SecurityPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/security/')({
  component: SecurityPage,
});
