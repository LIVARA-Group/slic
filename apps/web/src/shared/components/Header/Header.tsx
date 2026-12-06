import { buttonVariants } from '@heroui/react';
import { Link } from '@tanstack/react-router';
import { Code2 } from 'lucide-react';
import { ThemeSwitch } from '@/shared/components/ThemeSwitch';
import { MegaMenu } from './components/MegaMenu';
import { MobileNavigation } from './components/MobileNavigation';
import { UserMenu } from './components/UserMenu';
import { focusRing } from './constants';
import { GITHUB_URL } from './navigation';
import type { HeaderProps } from './navigation.types';

export function Header({ data, isLoading = false }: HeaderProps) {
  const isAuthenticated = Boolean(data);
  const showGuestActions = !isAuthenticated && !isLoading;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-default-200 bg-background/90 backdrop-blur-xl">
      <div className="mx-auto grid h-16 max-w-screen-2xl grid-cols-[1fr_auto_1fr] items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="SLIC home" className={`flex w-fit items-center ${focusRing}`}>
          <img src="/logo.png" alt="SLIC" className="h-15 w-auto object-contain" />
        </Link>

        <div className="hidden md:block">
          <MegaMenu />
        </div>

        <div className="col-start-3 flex items-center justify-end gap-2 md:col-start-auto">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="SLIC on GitHub"
            className={`hidden h-9 items-center gap-2 rounded-full px-3 text-sm text-muted transition-colors hover:text-foreground lg:inline-flex ${focusRing}`}
          >
            <Code2 className="size-4" />
            GitHub
          </a>

          <ThemeSwitch />

          {data ? (
            <UserMenu user={data} />
          ) : isLoading ? (
            <div
              aria-hidden="true"
              className="hidden h-9 w-28 rounded-full bg-default-100 sm:block"
            />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link to="/sign-in" className={buttonVariants({ variant: 'outline' })}>
                Sign in
              </Link>
              <Link to="/sign-up" className={buttonVariants({ variant: 'primary' })}>
                Get started
              </Link>
            </div>
          )}

          <MobileNavigation showGuestActions={showGuestActions} />
        </div>
      </div>
    </header>
  );
}
