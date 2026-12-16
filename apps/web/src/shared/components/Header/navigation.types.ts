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

export type { NavigationCategory, NavigationGroup, NavigationItem };
