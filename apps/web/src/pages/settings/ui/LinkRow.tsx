import { ExternalLink } from 'lucide-react';

export function LinkRow({ label, href = '#' }: { label: string; href?: string }) {
  return (
    <a
      href={href}
      className="flex items-center justify-between gap-4 py-4 text-sm font-medium outline-none transition-colors hover:text-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
      {label}
      <ExternalLink size={15} aria-hidden="true" className="text-muted" />
    </a>
  );
}
