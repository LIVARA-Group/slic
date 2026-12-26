import type { LinkProps } from '@tanstack/react-router';
import {
  AtSign,
  Bell,
  Fingerprint,
  HardDrive,
  Info,
  KeyRound,
  Laptop,
  Lock,
  type LucideIcon,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from 'lucide-react';

export interface NavItem {
  id: string;
  to: LinkProps['to'];
  label: string;
  icon: LucideIcon;
  tone?: 'danger';
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Add, remove or reorder tabs here. The sidebar renders from this list. */
export const SETTINGS_NAV: NavGroup[] = [
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'profile', to: '/settings/profile', label: 'Profile', icon: UserRound },
      { id: 'account', to: '/settings/account', label: 'Account', icon: AtSign },
    ],
  },
  {
    id: 'security',
    label: 'Security',
    items: [
      { id: 'security', to: '/settings/security', label: 'Security', icon: ShieldCheck },
      { id: 'passkeys', to: '/settings/passkeys', label: 'Passkeys', icon: Fingerprint },
      { id: 'sessions', to: '/settings/sessions', label: 'Sessions', icon: Laptop },
      { id: 'recovery', to: '/settings/recovery', label: 'Recovery', icon: KeyRound },
    ],
  },
  {
    id: 'preferences',
    label: 'Preferences',
    items: [
      { id: 'appearance', to: '/settings/appearance', label: 'Appearance', icon: Palette },
      {
        id: 'preferences',
        to: '/settings/preferences',
        label: 'Preferences',
        icon: SlidersHorizontal,
      },
      { id: 'notifications', to: '/settings/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    id: 'data',
    label: 'Data & privacy',
    items: [
      { id: 'data', to: '/settings/data', label: 'Data & storage', icon: HardDrive },
      { id: 'privacy', to: '/settings/privacy', label: 'Privacy', icon: Lock },
    ],
  },
  {
    id: 'other',
    label: 'Other',
    items: [
      { id: 'about', to: '/settings/about', label: 'About', icon: Info },
      { id: 'danger', to: '/settings/danger', label: 'Danger zone', icon: Trash2, tone: 'danger' },
    ],
  },
];
