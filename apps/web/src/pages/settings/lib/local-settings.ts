import { toast } from '@heroui/react';
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@/api/api';

export interface LocalSettings {
  timeZone: string;
  dateFormat: 'dmy-dot' | 'mdy' | 'iso';
}

const DEFAULTS: LocalSettings = { timeZone: 'auto', dateFormat: 'dmy-dot' };
const listeners = new Set<() => void>();
let current = DEFAULTS;
let activeAccountId: string | null = null;

function storageKey(accountId: string) {
  return `slic:settings:${accountId}`;
}

function read(accountId: string): LocalSettings {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(storageKey(accountId)) ?? '{}');
    if (!raw || typeof raw !== 'object') return DEFAULTS;
    const value = raw as Partial<LocalSettings>;
    return {
      timeZone: typeof value.timeZone === 'string' ? value.timeZone : DEFAULTS.timeZone,
      dateFormat:
        value.dateFormat === 'dmy-dot' || value.dateFormat === 'mdy' || value.dateFormat === 'iso'
          ? value.dateFormat
          : DEFAULTS.dateFormat,
    };
  } catch {
    return DEFAULTS;
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persist(accountId: string, value: LocalSettings) {
  try {
    window.localStorage.setItem(storageKey(accountId), JSON.stringify(value));
  } catch {
    // PostgreSQL remains the source of truth when browser storage is unavailable.
  }
}

export function useLocalSettings(accountId: string) {
  const settings = useSyncExternalStore(
    subscribe,
    () => (activeAccountId === accountId ? current : DEFAULTS),
    () => DEFAULTS,
  );
  useEffect(() => {
    if (activeAccountId === accountId) return;
    activeAccountId = accountId;
    current = read(accountId);
    emit();
    void api
      .get<{ preferences?: Partial<LocalSettings> }>('/auth/settings/preferences')
      .then(({ preferences }) => {
        if (activeAccountId !== accountId) return;
        current = {
          timeZone: preferences?.timeZone ?? current.timeZone,
          dateFormat: preferences?.dateFormat ?? current.dateFormat,
        };
        persist(accountId, current);
        emit();
      })
      .catch(() => {});
  }, [accountId]);
  return settings;
}

export function setLocalSetting<K extends keyof LocalSettings>(
  accountId: string,
  key: K,
  value: LocalSettings[K],
) {
  if (activeAccountId !== accountId) return;
  current = { ...current, [key]: value };
  persist(accountId, current);
  emit();
  void api
    .put('/auth/settings/preferences', { preferences: { [key]: value } })
    .catch(() => toast.danger('Could not save this preference. Try again.'));
}

export function getCurrentLocalSettings() {
  return current;
}
