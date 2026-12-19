import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { authWhoamiQueryOptions } from '@/api/queries/auth/auth';
import { sessionQueryOptions } from '@/api/queries/auth/session';
import { AuthContext } from '../contexts/auth.context';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data: session, isPending } = useQuery({
    ...sessionQueryOptions,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const { data: user } = useQuery({
    ...authWhoamiQueryOptions,
    enabled: !!session,
  });

  const refreshAuth = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: sessionQueryOptions.queryKey,
    });

    await queryClient.invalidateQueries({
      queryKey: authWhoamiQueryOptions.queryKey,
    });
  }, [queryClient]);

  const value = useMemo(
    () => ({
      session: session ?? null,
      user: session ? (user ?? null) : null,
      isPending,
      refreshAuth,
    }),
    [session, user, isPending, refreshAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
