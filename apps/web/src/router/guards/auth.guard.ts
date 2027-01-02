import { redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '@/features/auth/api/session';
import type { RouterContext } from '@/routes/__root';

export const requireAuth = async ({ context }: { context: RouterContext }) => {
  const session = await context.queryClient.fetchQuery({
    ...sessionQueryOptions,
    staleTime: 0,
  });

  if (!session?.authenticated) {
    throw redirect({
      to: '/sign-in',
    });
  }
};

export const requireGuest = async ({ context }: { context: RouterContext }) => {
  const session = await context.queryClient.fetchQuery({
    ...sessionQueryOptions,
    staleTime: 0,
  });

  if (session?.authenticated) {
    throw redirect({
      to: '/',
    });
  }
};
