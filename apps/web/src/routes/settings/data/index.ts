import { createFileRoute } from '@tanstack/react-router';
import { DataPage } from '@/pages/settings';

export const Route = createFileRoute('/settings/data/')({
  component: DataPage,
});
