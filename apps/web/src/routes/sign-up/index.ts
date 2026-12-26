import { createFileRoute } from '@tanstack/react-router';
import { SignUpPage } from '@/pages/sign-up';
import { requireGuest } from '@/router/guards/auth.guard';

export const Route = createFileRoute('/sign-up/')({
  component: SignUpPage,
  beforeLoad: requireGuest,
});
