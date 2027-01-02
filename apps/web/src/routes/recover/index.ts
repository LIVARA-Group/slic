import { createFileRoute } from '@tanstack/react-router';
import { RecoverPage } from '@/pages/recover';
import { requireGuest } from '@/router/guards/auth.guard';

export const Route = createFileRoute('/recover/')({
  component: RecoverPage,
  beforeLoad: requireGuest,
});
