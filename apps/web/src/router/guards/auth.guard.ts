import { redirect } from '@tanstack/react-router';
import { sessionQueryOptions } from '@/api/queries/auth/session';
import { queryClient } from '../../shared/lib/query-client';

const ensureLoaded = async (): Promise<boolean> => {
  const session = await queryClient.query({
    ...sessionQueryOptions,
    staleTime: 0,
  });

  return session?.authenticated === true;
};

export const requireAuth = async () => {
  if (!(await ensureLoaded())) {
    throw redirect({
      to: '/sign-up',
    });
  }
};

export const requireGuest = async () => {
  if (await ensureLoaded()) {
    throw redirect({
      to: '/',
    });
  }
};
