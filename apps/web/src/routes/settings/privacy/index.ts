import { createFileRoute } from '@tanstack/react-router';
import { PrivacyPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/privacy/')({
  component: PrivacyPage,
});
