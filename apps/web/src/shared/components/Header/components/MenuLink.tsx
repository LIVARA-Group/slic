import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';

import { focusRing } from '../constants';
import type { NavigationItem } from '../navigation.types';
import { isAvailable } from '../utils';

/** Plain text link: label, ↗ for external, "Soon" pill for unfinished pages. */
export function MenuLink({
  item,
  size = 'lg',
  onSelect,
}: {
  item: NavigationItem;
  size?: 'lg' | 'md';
  onSelect: () => void;
}) {
  const available = isAvailable(item);

  const className = `inline-flex items-center gap-2 rounded-md py-1.5 font-medium transition-colors ${
    size === 'lg' ? 'text-[15px]' : 'text-sm'
  } ${
    available ? 'text-foreground hover:text-foreground/60' : 'cursor-default text-foreground/55'
  } ${focusRing}`;

  const content = (
    <>
      {item.label}
      {item.href && <ArrowUpRight className="size-3.5 text-muted" />}
      {!available && (
        <span className="rounded-full bg-default-100 px-2 py-0.5 text-[11px] font-normal leading-4 text-muted">
          Soon
        </span>
      )}
    </>
  );

  if (item.to) {
    return (
      <Link to={item.to} title={item.description} className={className} onClick={onSelect}>
        {content}
      </Link>
    );
  }

  if (item.href) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        title={item.description}
        className={className}
        onClick={onSelect}
      >
        {content}
      </a>
    );
  }

  return (
    <span aria-disabled="true" title={item.description} className={className}>
      {content}
    </span>
  );
}
