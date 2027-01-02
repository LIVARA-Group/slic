import { createFileRoute } from '@tanstack/react-router';
import { PreferencesPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/preferences/')({
  component: PreferencesPage,
});
