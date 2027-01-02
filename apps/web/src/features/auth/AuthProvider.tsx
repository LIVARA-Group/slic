import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { authWhoamiQueryOptions } from '@/features/auth/api/auth';
import { sessionQueryOptions } from '@/features/auth/api/session';
import { AuthContext } from '@/features/auth/auth.context';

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

  // Sign-out, deletion and account switches all end up here: drop the previous account's data.
  const accountId = session?.accountId ?? null;
  const previousAccountId = useRef(accountId);

  useEffect(() => {
    if (previousAccountId.current && previousAccountId.current !== accountId) {
      queryClient.removeQueries({ queryKey: ['auth', 'settings'] });
      queryClient.removeQueries({ queryKey: authWhoamiQueryOptions.queryKey });
    }
    previousAccountId.current = accountId;
  }, [accountId, queryClient]);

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
