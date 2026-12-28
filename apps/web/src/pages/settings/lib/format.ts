export function formatDeviceType(value: string | null) {
  switch (value) {
    case 'singleDevice':
      return 'Single-device';
    case 'multiDevice':
      return 'Multi-device';
    default:
      return value ?? 'Unknown';
  }
}

export function formatTransport(value: string) {
  const labels: Record<string, string> = {
    usb: 'USB',
    nfc: 'NFC',
    ble: 'Bluetooth LE',
    internal: 'Internal',
    hybrid: 'Hybrid',
  };

  return labels[value] ?? value;
}

export function formatDateTime(value: string | Date | null): string {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  const settings = getCurrentLocalSettings();

  const locale =
    settings.dateFormat === 'mdy' ? 'en-US' : settings.dateFormat === 'iso' ? 'en-CA' : 'en-GB';
  const formatted = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(settings.timeZone !== 'auto' ? { timeZone: settings.timeZone } : {}),
  }).format(date);
  return settings.dateFormat === 'dmy-dot' ? formatted.replaceAll('/', '.') : formatted;
}

import { getCurrentLocalSettings } from './local-settings';
