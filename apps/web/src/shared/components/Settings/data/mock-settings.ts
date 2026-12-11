import type { SettingsPasskey, SettingsSession, SettingsUser } from '../types';

export const mockUser: SettingsUser = {
  username: 'andrii',
  email: 'andrii@example.com',
  emailVerified: true,
};

export const mockPasskeys: SettingsPasskey[] = [
  {
    id: 'passkey-1',
    name: 'Windows Hello',
    detail: 'This device',
    added: 'Dec 2, 2026',
    current: true,
  },
  { id: 'passkey-2', name: 'iCloud Keychain', detail: 'Apple device', added: 'Nov 18, 2026' },
];

export const mockSessions: SettingsSession[] = [
  {
    id: 'session-1',
    name: 'Windows PC',
    location: 'Lviv, Ukraine',
    lastActive: 'Active now',
    device: 'desktop',
    current: true,
  },
  {
    id: 'session-2',
    name: 'MacBook Pro',
    location: 'Lviv, Ukraine',
    lastActive: '2 hours ago',
    device: 'laptop',
  },
  {
    id: 'session-3',
    name: 'iPhone',
    location: 'Lviv, Ukraine',
    lastActive: 'Yesterday',
    device: 'mobile',
  },
];
