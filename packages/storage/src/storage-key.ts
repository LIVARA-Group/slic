/** Validate an object key before it reaches a storage backend. */
export function assertStorageKey(key: string): string {
  if (!key || key.startsWith('/') || key.includes('\\') || key.includes('\0')) {
    throw new Error('Invalid storage key');
  }

  const segments = key.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error('Invalid storage key');
  }

  return key;
}
