import type { AccountSessionsResponse, SessionSchema } from '@repo/shared';
import type { SessionDevice, SessionView } from '../lib/types';

function getDevice(userAgent: string | null): SessionDevice {
  if (!userAgent) return 'unknown';

  if (/iPad|Tablet/i.test(userAgent)) return 'tablet';
  if (/Mobile|Android|iPhone/i.test(userAgent)) return 'mobile';

  return 'desktop';
}

function getDeviceName(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';

  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/Android/i.test(userAgent)) return 'Android device';
  if (/Windows/i.test(userAgent)) return 'Windows PC';
  if (/Macintosh|Mac OS/i.test(userAgent)) return 'Mac';
  if (/Linux/i.test(userAgent)) return 'Linux PC';

  return 'Unknown device';
}

function getCountryFlag(countryCode: string | null): string {
  if (!countryCode || !/^[a-z]{2}$/i.test(countryCode)) return '🌐';

  return String.fromCodePoint(
    ...countryCode
      .toUpperCase()
      .split('')
      .map((char) => 127397 + char.charCodeAt(0)),
  );
}

function getLocation(session: SessionSchema): string {
  const location = session.location;

  if (!location) return 'Unknown location';

  return [location.city, location.country].filter(Boolean).join(', ') || 'Unknown location';
}

function getLastActive(date: string): string {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60_000);

  return new Intl.RelativeTimeFormat('en', {
    numeric: 'auto',
  }).format(-minutes, 'minute');
}

export function mapSession(session: SessionSchema, currentSession: string | null): SessionView {
  return {
    id: session.id,
    name: getDeviceName(session.userAgent),
    device: getDevice(session.userAgent),
    location: getLocation(session),
    countryFlag: getCountryFlag(session.location?.countryCode ?? null),
    ipAddress: session.ipAddress ?? 'Unknown IP',
    lastActive: getLastActive(session.updatedAt),
    current: session.id === currentSession,
  };
}

export function hasOtherSessions(sessions: AccountSessionsResponse | null | undefined): boolean {
  return sessions?.items.some((session) => session.id !== sessions.currentSession) ?? false;
}
