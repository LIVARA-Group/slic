import { ToastProvider } from '@heroui/react';
import type { SessionResponse } from '@repo/shared';
import { type QueryClient, useQuery } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { ThemeProvider } from 'next-themes';
import { lazy, Suspense } from 'react';
import { authWhoamiQueryOptions } from '@/api/queries/auth/auth';
import { sessionQueryOptions } from '@/api/queries/auth/session';
import { ErrorComponent } from '@/router/error';
import { Header } from '@/shared/components/Header';
import { NotFoundComponent } from '@/shared/components/NotFoundComponent';
import { ServerStatusBanner } from '@/shared/components/ServerStatusBanner';

export interface RouterContext {
  queryClient: QueryClient;
  auth: SessionResponse | null;
}

const Devtools = import.meta.env.DEV
  ? lazy(async () => {
      const [{ TanStackRouterDevtools }, { ReactQueryDevtools }] = await Promise.all([
        import('@tanstack/react-router-devtools'),
        import('@tanstack/react-query-devtools'),
      ]);

      return {
        default: () => (
          <>
            <TanStackRouterDevtools position="bottom-right" />
            <ReactQueryDevtools buttonPosition="bottom-left" />
          </>
        ),
      };
    })
  : () => null;

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => {
    const auth = await context.queryClient.query({
      ...sessionQueryOptions,
      staleTime: 0,
    });

    return { auth };
  },
  component: RootLayout,
  errorComponent: ErrorComponent,
  notFoundComponent: NotFoundComponent,
});

function RootLayout() {
  const { data, isPending } = useQuery(authWhoamiQueryOptions);

  return (
    <ThemeProvider
      attribute={['class', 'data-theme']}
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <div className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        <ServerStatusBanner />

        <Header data={data} isLoading={isPending} />

        <main className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </main>

        <ToastProvider placement="top" />

        <Suspense fallback={null}>
          <Devtools />
        </Suspense>
      </div>
    </ThemeProvider>
  );
}
