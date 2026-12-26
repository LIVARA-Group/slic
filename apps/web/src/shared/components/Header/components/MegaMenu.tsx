import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { CLOSE_DELAY, focusRing, OPEN_DELAY } from '../constants';
import { navigation } from '../navigation';
import { MenuLink } from './MenuLink';

export function MegaMenu() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [open, setOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const panelId = useId();

  const activeCategory = navigation[activeIndex];

  const clearTimers = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  };

  const close = () => {
    clearTimers();
    setOpen(false);
  };

  useEffect(() => clearTimers, []);

  // Hover intent lives here (not as JSX handlers) because the wrapper is a plain div.
  // Keyboard access goes through the nav buttons.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const handleEnter = () => clearTimeout(closeTimer.current);
    const handleLeave = () => {
      clearTimeout(openTimer.current);
      closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
    };

    root.addEventListener('mouseenter', handleEnter);
    root.addEventListener('mouseleave', handleLeave);

    return () => {
      root.removeEventListener('mouseenter', handleEnter);
      root.removeEventListener('mouseleave', handleLeave);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;

      if (target instanceof Node && rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close();
        triggerRefs.current[activeIndex]?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, activeIndex]);

  if (!activeCategory) return null;

  const handleTriggerHover = (index: number) => {
    clearTimeout(closeTimer.current);
    if (open) {
      setActiveIndex(index);
      return;
    }
    clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => {
      setActiveIndex(index);
      setOpen(true);
    }, OPEN_DELAY);
  };

  const handleNavKeyDown = (event: React.KeyboardEvent) => {
    const last = navigation.length - 1;
    let next: number | null = null;

    if (event.key === 'ArrowRight') next = activeIndex === last ? 0 : activeIndex + 1;
    if (event.key === 'ArrowLeft') next = activeIndex === 0 ? last : activeIndex - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;

    if (next !== null) {
      event.preventDefault();
      setActiveIndex(next);
      triggerRefs.current[next]?.focus();
    }
  };

  return (
    <div ref={rootRef}>
      <nav
        aria-label="Main navigation"
        className="flex items-center gap-1"
        onKeyDown={handleNavKeyDown}
      >
        {navigation.map((category, index) => {
          const isOpen = open && activeIndex === index;

          return (
            <button
              key={category.label}
              ref={(node) => {
                triggerRefs.current[index] = node;
              }}
              type="button"
              aria-haspopup="true"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onMouseEnter={() => handleTriggerHover(index)}
              onClick={() => {
                clearTimers();
                if (isOpen) {
                  close();
                } else {
                  setActiveIndex(index);
                  setOpen(true);
                }
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${focusRing} ${
                isOpen ? 'bg-default-100 text-foreground' : 'text-muted hover:text-foreground'
              }`}
            >
              {category.label}
              <ChevronDown
                className={`size-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/*
        Full-width flyout. It anchors to the sticky <header> (the nearest positioned
        ancestor), so it sits flush under the header's bottom border.
      */}
      <div
        id={panelId}
        aria-hidden={!open}
        className={`absolute inset-x-0 top-full z-50 border-b border-default-200 bg-background shadow-xl shadow-black/10 transition-[opacity,transform,visibility] duration-150 motion-reduce:transition-none ${
          open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'
        }`}
      >
        <div className="mx-auto max-w-screen-2xl px-4 py-9 sm:px-6 lg:px-8">
          <div
            className="grid gap-x-10 gap-y-8"
            style={{
              gridTemplateColumns: `repeat(${activeCategory.groups.length}, minmax(0, 14rem))`,
            }}
          >
            {activeCategory.groups.map((group) => (
              <div key={group.label}>
                <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                  {group.label}
                </p>

                <ul className="space-y-1">
                  {group.items.map((item) => (
                    <li key={item.label}>
                      <MenuLink item={item} onSelect={close} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
