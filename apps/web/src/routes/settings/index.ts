import { createFileRoute } from '@tanstack/react-router';
import { SettingsIndex } from '@/pages/settings';

export const Route = createFileRoute('/settings/')({
  component: SettingsIndex,
});
