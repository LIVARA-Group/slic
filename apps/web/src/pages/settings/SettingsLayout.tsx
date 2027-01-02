import { Spinner } from '@heroui/react';
import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { SettingsNav } from './components/SettingsNav';

export function SettingsLayout() {
  const { user, isPending } = useAuth();

  // Below md the settings are a two-step flow: /settings is the menu, every other route is a page.
  const isMenu = useRouterState({
    select: (state) => state.location.pathname.replace(/\/$/, '') === '/settings',
  });

  if (isPending) {
    return (
      <div className="grid min-h-[50dvh] place-items-center">
        <Spinner />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 py-8 md:px-8 md:py-12">
      <div className="flex flex-col gap-8 md:flex-row md:items-start lg:gap-16">
        {/* top-24 leaves room for the app navbar */}
        <aside
          className={`w-full shrink-0 flex-col md:sticky md:top-24 md:max-h-[calc(100dvh-8rem)] md:w-48 lg:w-56 ${
            isMenu ? 'flex' : 'hidden md:flex'
          }`}
        >
          <h1 className="text-sm font-semibold">Settings</h1>
          <SettingsNav />
        </aside>

        <main className={`min-w-0 flex-1 ${isMenu ? 'hidden md:block' : 'block'}`}>
          <Link
            to="/settings"
            className="mb-5 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-foreground md:hidden"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Settings
          </Link>

          <Outlet />
        </main>
      </div>
    </div>
  );
}
