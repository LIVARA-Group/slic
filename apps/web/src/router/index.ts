import { createRouter } from '@tanstack/react-router';
import { ErrorComponent } from '@/router/error';
import { routeTree } from '@/routeTree.gen';
import { queryClient } from '@/shared/lib/query-client';

export const router = createRouter({
  routeTree,
  context: {
    queryClient,
    auth: null,
  },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  defaultStaleTime: 10_000,
  defaultErrorComponent: ErrorComponent,
  notFoundMode: 'fuzzy',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
