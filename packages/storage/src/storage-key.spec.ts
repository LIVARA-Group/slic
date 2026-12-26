import { describe, expect, it } from 'vitest';
import { assertStorageKey } from './storage-key.js';

describe('assertStorageKey', () => {
  it('accepts a nested object key', () => {
    expect(assertStorageKey('avatars/account-id/avatar.webp')).toBe(
      'avatars/account-id/avatar.webp',
    );
  });

  it.each(['', '/absolute', '../escape', 'avatars/../escape', 'avatars\\escape', 'avatars//empty'])(
    'rejects unsafe key %s',
    (key) => expect(() => assertStorageKey(key)).toThrow('Invalid storage key'),
  );
});
