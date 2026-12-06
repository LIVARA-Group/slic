import { Button, Dropdown, Separator } from '@heroui/react';
import type { AuthWhoamiResponse } from '@repo/shared';
import { Link } from '@tanstack/react-router';
import { ChevronDown, LogOut, Menu, Settings, ShieldCheck, UserRound } from 'lucide-react';
import { useLogoutSessionMutation } from '@/api/mutations/logout-session.mutation';
import { ThemeSwitch } from '@/shared/components/ThemeSwitch';

const navigation = [
  { label: 'Home', to: '/' },
  { label: 'Registration', to: '/sign-in' },
  { label: 'Authorization', to: '/sign-up' },
] as const;

const accountNavigation = [
  { label: 'Profile', to: '/', icon: UserRound },
  { label: 'Settings', to: '/', icon: Settings },
] as const;

function NavigationLinks() {
  return navigation.map(({ label, to }) => (
    <Link
      key={to}
      to={to}
      activeOptions={{ exact: to === '/' }}
      activeProps={{
        className: 'bg-default/10 text-foreground',
      }}
      className={[
        'rounded-lg px-3 py-2 text-sm font-medium',
        'text-muted transition-colors',
        'hover:bg-default/10 hover:text-foreground',
      ].join(' ')}
    >
      {label}
    </Link>
  ));
}

function DropdownNavigation() {
  return (
    <>
      {navigation.map(({ label, to }) => (
        <Dropdown.Item key={to} textValue={label}>
          <Link to={to} className="flex w-full items-center">
            {label}
          </Link>
        </Dropdown.Item>
      ))}
    </>
  );
}

function AccountMenu({ data }: { data: AuthWhoamiResponse }) {
  const { mutate } = useLogoutSessionMutation();

  return (
    <Dropdown>
      <Dropdown.Trigger>
        <Button
          variant="outline"
          size="md"
          className="gap-2 px-2 sm:px-3"
          aria-label="Open account menu"
        >
          <UserRound className="size-4 shrink-0" />
          <span className="hidden max-w-32 truncate text-sm sm:block">{data.username}</span>
          <ChevronDown className="size-3.5 text-muted" />
        </Button>
      </Dropdown.Trigger>

      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu aria-label="Account navigation">
          {accountNavigation.map(({ label, to, icon: Icon }) => (
            <Dropdown.Item key={to} textValue={label}>
              <Link to={to} className="flex w-full items-center gap-2">
                <Icon className="size-4" />
                {label}
              </Link>
            </Dropdown.Item>
          ))}

          <Separator />

          <Dropdown.Item
            textValue="Email verification"
            isDisabled
            className={data.emailVerified ? 'text-success' : 'text-warning'}
          >
            <div className="flex w-full items-center justify-between gap-4">
              <span className="flex items-center gap-2">
                <ShieldCheck className="size-4" />
                Email verification
              </span>

              <span className="text-xs font-medium">
                {data.emailVerified ? 'Verified' : 'Unverified'}
              </span>
            </div>
          </Dropdown.Item>

          <Separator />

          <Dropdown.Item
            className="text-danger"
            textValue="Sign out"
            variant="danger"
            onAction={() => mutate()}
          >
            <LogOut className="size-4" />
            Sign out
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

function MobileMenu({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <Dropdown>
      <Dropdown.Trigger>
        <Button isIconOnly variant="ghost" size="md" aria-label="Open navigation menu">
          <Menu className="size-5" />
        </Button>
      </Dropdown.Trigger>

      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu aria-label="Mobile navigation">
          <DropdownNavigation />

          {!isAuthenticated && (
            <Dropdown.Item textValue="Sign in">
              <Link to="/sign-in" className="flex w-full items-center">
                Sign in
              </Link>
            </Dropdown.Item>
          )}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

interface HeaderProps {
  data: AuthWhoamiResponse | null | undefined;
}

export function Header({ data }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-separator bg-background/90 backdrop-blur-xl">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
      >
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight text-foreground"
          aria-label="SLIC home"
        >
          <img className="object-cover size-16" src="/logo.png" alt="slic" />
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          <NavigationLinks />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="flex items-center gap-2">
            <a
              href="https://github.com/LIVARA-Group/slic"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SLIC on GitHub"
              className="inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-default/10 hover:text-foreground"
            >
              <Button isIconOnly variant="ghost">
                <img
                  className="size-4 dark:invert"
                  src="https://cdn.simpleicons.org/github"
                  alt="GitHub"
                />
              </Button>
            </a>

            <ThemeSwitch />
          </div>

          <div className="mx-2 hidden text-foreground h-5 w-px bg-separator sm:block" />

          {data ? (
            <AccountMenu data={data} />
          ) : (
            <Button variant="primary" size="md" className="hidden sm:inline-flex">
              <Link to="/sign-up">Get started</Link>
            </Button>
          )}

          <div className="md:hidden">
            <MobileMenu isAuthenticated={!data} />
          </div>
        </div>
      </nav>
    </header>
  );
}
