import { createFileRoute } from '@tanstack/react-router';
import { SettingsLayout } from '@/pages/settings';
import { requireAuth } from '@/router/guards/auth.guard';

export const Route = createFileRoute('/settings')({
  beforeLoad: requireAuth,
  component: SettingsLayout,
});
