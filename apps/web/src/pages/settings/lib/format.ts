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

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(date)
    .replaceAll('/', '.');
}
