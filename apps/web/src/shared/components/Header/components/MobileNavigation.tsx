import { Button, buttonVariants } from '@heroui/react';
import { Link } from '@tanstack/react-router';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { focusRing } from '../constants';
import { navigation } from '../navigation';
import { MenuLink } from './MenuLink';

export function MobileNavigation({ showGuestActions }: { showGuestActions: boolean }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(0);
  const rootRef = useRef<HTMLDivElement>(null);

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
    <div ref={rootRef} className="relative md:hidden">
      <Button
        isIconOnly
        variant="tertiary"
        aria-label={open ? 'Close navigation' : 'Open navigation'}
        aria-expanded={open}
        onPress={() => setOpen((value) => !value)}
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </Button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-3 max-h-[80vh] w-[min(92vw,380px)] overflow-y-auto rounded-2xl border border-default-200 bg-background p-2 shadow-2xl shadow-black/30">
          {navigation.map((category, index) => {
            const Icon = category.icon;
            const isActive = activeIndex === index;

            return (
              <section key={category.label}>
                <button
                  type="button"
                  aria-expanded={isActive}
                  onClick={() => setActiveIndex(isActive ? null : index)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-default-100 ${focusRing}`}
                >
                  <Icon className="size-4" />
                  <span className="flex-1 text-sm font-medium">{category.label}</span>
                  <ChevronDown
                    className={`size-4 transition-transform motion-reduce:transition-none ${
                      isActive ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isActive && (
                  <div className="mb-2 ml-5 space-y-4 border-l border-default-200 py-1 pl-4">
                    {category.groups.map((group) => (
                      <div key={group.label}>
                        <p className="mb-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                          {group.label}
                        </p>
                        <ul>
                          {group.items.map((item) => (
                            <li key={item.label}>
                              <MenuLink item={item} size="md" onSelect={() => setOpen(false)} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          {showGuestActions && (
            <>
              <div className="my-2 border-t border-default-200" />

              <div className="flex justify-between items-center gap-2 p-1">
                <Link
                  to="/sign-in"
                  className={buttonVariants({ variant: 'outline', className: 'w-full' })}
                  onClick={() => setOpen(false)}
                >
                  Sign in
                </Link>

                <Link
                  to="/sign-up"
                  className={buttonVariants({ variant: 'primary', className: 'w-full' })}
                  onClick={() => setOpen(false)}
                >
                  Get started
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
