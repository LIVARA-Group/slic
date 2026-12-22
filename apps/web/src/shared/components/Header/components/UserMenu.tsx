import { Avatar, Button, buttonVariants } from '@heroui/react';
import type { AuthWhoamiResponse } from '@repo/shared';
import { Link } from '@tanstack/react-router';
import { Check, ChevronDown, ChevronRight, LogOut, Settings, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLogoutSessionMutation } from '@/api/mutations/auth/logout-session.mutation';
import { focusRing } from '../constants';

function UserAvatar({
  username,
  imageUrl,
  className,
}: {
  username: string;
  imageUrl: string | null;
  className: string;
}) {
  const initial = username.trim().charAt(0).toUpperCase() || '?';

  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground font-semibold text-background ${className}`}
    >
      {imageUrl ? (
        <img src={imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}

interface Props {
  user: AuthWhoamiResponse;
}

export function UserMenu({ user }: Props) {
  const { mutate } = useLogoutSessionMutation();

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;

      if (target instanceof Node && rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`Account menu for ${user.username}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex h-9 items-center gap-2 rounded-full border border-default-200 py-1 pl-1 pr-3 text-sm font-medium transition-colors hover:bg-default-100 ${focusRing} ${open ? 'bg-default-100' : ''}`}
      >
        <Avatar size="sm" className="size-7 text-xs rounded-full">
          {user.imageUrl && <Avatar.Image alt="" src={user.imageUrl} />}
          <Avatar.Fallback>{user.username.trim().charAt(0).toUpperCase() || '?'}</Avatar.Fallback>
        </Avatar>
        <span className="hidden max-w-30 truncate sm:inline">{user.username}</span>
        <ChevronDown
          className={`size-3.5 text-muted transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <div
        id={panelId}
        aria-hidden={!open}
        className={`absolute right-0 top-full z-50 mt-3 w-72 rounded-2xl border border-default-200 bg-background p-2 shadow-2xl shadow-black/30 transition-[opacity,transform,visibility] duration-150 motion-reduce:transition-none ${open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'}`}
      >
        <div className="flex items-center gap-3 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{user.username}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
        </div>

        <p
          className={`mx-3 mb-2 inline-flex items-center gap-1.5 text-xs ${user.emailVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
        >
          {user.emailVerified ? (
            <>
              <Check className="size-3.5" />
              Email verified
            </>
          ) : (
            <>
              <TriangleAlert className="size-3.5" />
              Email not verified
            </>
          )}
        </p>

        <div className="my-1 border-t border-default-200" />

        <div className="flex flex-col gap-1">
          <Link
            to="/settings"
            onClick={() => setOpen(false)}
            className={buttonVariants({
              variant: 'ghost',
              size: 'sm',
              className: 'flex w-full items-center gap-3',
            })}
          >
            <Settings className="size-4" />
            Settings
            <ChevronRight className="ml-auto size-3.5" />
          </Link>

          <Button
            onClick={() => {
              setOpen(false);
              mutate();
            }}
            variant="danger-soft"
            size="sm"
            className={'flex w-full items-center gap-3'}
          >
            <LogOut className="size-4" />
            Sign out
            <ChevronRight className="ml-auto size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
