import type { SessionResponse } from '@repo/shared';
import { useQuery } from '@tanstack/react-query';
import { sessionQueryOptions } from '@/api/queries/auth/session';

export type SuccessfulAuth = {
  isLoggedIn: true;
  isLoading: false;
  status: 'success';
  data: SessionResponse;
};

export type UseAuthResult =
  | {
      isLoggedIn: false;
      isLoading: true;
      status: 'pending';
      data: undefined;
    }
  | {
      isLoggedIn: false;
      isLoading: false;
      status: 'success';
      data: undefined;
    }
  | SuccessfulAuth;

export function useAuth(): UseAuthResult {
  const authQuery = useQuery(sessionQueryOptions);

  if (authQuery.status === 'pending') {
    return {
      isLoggedIn: false,
      isLoading: true,
      status: 'pending',
      data: undefined,
    };
  }

  if (authQuery.status === 'error') {
    throw authQuery.error;
  }

  if (authQuery.data === null) {
    return {
      isLoggedIn: false,
      isLoading: false,
      status: 'success',
      data: undefined,
    };
  }

  return {
    isLoggedIn: true,
    isLoading: false,
    status: 'success',
    data: authQuery.data,
  };
}
