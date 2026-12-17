import {
  AtSign,
  Bell,
  Fingerprint,
  HardDrive,
  Info,
  KeyRound,
  Laptop,
  Lock,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

export type TabId =
  | 'profile'
  | 'account'
  | 'security'
  | 'passkeys'
  | 'sessions'
  | 'recovery'
  | 'appearance'
  | 'preferences'
  | 'notifications'
  | 'data'
  | 'privacy'
  | 'about'
  | 'danger';

export interface NavItem {
  id: TabId;
  label: string;
  icon: LucideIcon;
  tone?: 'danger';
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const DEFAULT_TAB: TabId = 'profile';

/** Add, remove or reorder tabs here. The sidebar renders from this list. */
export const SETTINGS_NAV: NavGroup[] = [
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'profile', label: 'Profile', icon: UserRound },
      { id: 'account', label: 'Account', icon: AtSign },
    ],
  },
  {
    id: 'security',
    label: 'Security',
    items: [
      { id: 'security', label: 'Security', icon: ShieldCheck },
      { id: 'passkeys', label: 'Passkeys', icon: Fingerprint },
      { id: 'sessions', label: 'Sessions', icon: Laptop },
      { id: 'recovery', label: 'Recovery', icon: KeyRound },
    ],
  },
  {
    id: 'preferences',
    label: 'Preferences',
    items: [
      { id: 'appearance', label: 'Appearance', icon: Palette },
      { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    id: 'data',
    label: 'Data & privacy',
    items: [
      { id: 'data', label: 'Data & storage', icon: HardDrive },
      { id: 'privacy', label: 'Privacy', icon: Lock },
    ],
  },
  {
    id: 'other',
    label: 'Other',
    items: [
      { id: 'about', label: 'About', icon: Info },
      { id: 'danger', label: 'Danger zone', icon: Trash2, tone: 'danger' },
    ],
  },
];
