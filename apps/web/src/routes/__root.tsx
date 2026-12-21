import { ToastProvider } from '@heroui/react';
import { type QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { ThemeProvider } from 'next-themes';
import { lazy, Suspense } from 'react';
import { ErrorComponent } from '@/router/error';
import { Header } from '@/shared/components/Header';
import { NotFoundComponent } from '@/shared/components/NotFoundComponent';
import { ServerStatusBanner } from '@/shared/components/ServerStatusBanner';
import { AuthProvider } from '@/shared/providers/AuthProvider';
import { ReauthenticationProvider } from '@/shared/providers/ReauthenticationProvider';

export interface RouterContext {
  queryClient: QueryClient;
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
  component: RootLayout,
  errorComponent: ErrorComponent,
  notFoundComponent: NotFoundComponent,
});

function RootLayout() {
  return (
    <ThemeProvider
      attribute={['class', 'data-theme']}
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <AuthProvider>
        <ReauthenticationProvider>
          <div className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
            <ServerStatusBanner />

            <Header />

            <main className="flex min-h-0 flex-1 flex-col">
              <Outlet />
            </main>

            <ToastProvider placement="top" />

            <Suspense fallback={null}>
              <Devtools />
            </Suspense>
          </div>
        </ReauthenticationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
