import { ToastProvider } from '@heroui/react';
import type { SessionResponse } from '@repo/shared';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { sessionQueryOptions } from '@/api/queries/auth/session';
import { ErrorComponent } from '@/router/error';
import { NotFoundComponent } from '@/shared/components/NotFoundComponent';
import { ServerStatusBanner } from '@/shared/components/ServerStatusBanner';
import { ThemeSwitch } from '@/shared/components/ThemeSwitch';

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
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <ServerStatusBanner />

      <div className="fixed top-4 right-4 z-50">
        <ThemeSwitch />
      </div>

      <Outlet />

      <ToastProvider placement="top" />

      <Suspense fallback={null}>
        <Devtools />
      </Suspense>
    </div>
  );
}
