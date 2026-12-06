import type { AuthWhoamiResponse } from '@repo/shared';
import type { LucideIcon } from 'lucide-react';

type NavigationItem = {
  label: string;
  /** Shown as a tooltip only, the menu itself stays label-only */
  description: string;
  to?: '/';
  href?: string;
};

type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

type NavigationCategory = {
  label: string;
  icon: LucideIcon;
  groups: NavigationGroup[];
};

type HeaderProps = {
  /** Current user, or null/undefined for a guest */
  data?: AuthWhoamiResponse | null;
  /** Pass `isPending` from the whoami query so guests' buttons don't flash for signed-in users */
  isLoading?: boolean;
};

export type { HeaderProps, NavigationCategory, NavigationGroup, NavigationItem };
