import { describe, expect, it } from 'vitest';
import { updateSettingsRequestSchema } from './settings.request.js';

describe('updateSettingsRequestSchema', () => {
  it('accepts known preference and notification values', () => {
    expect(
      updateSettingsRequestSchema.safeParse({
        preferences: { timeZone: 'Europe/Kyiv', dateFormat: 'iso' },
        notifications: { 'sign-in:email': false },
      }).success,
    ).toBe(true);
  });

  it('rejects unknown preference fields and malformed notification keys', () => {
    expect(
      updateSettingsRequestSchema.safeParse({ preferences: { arbitrary: 'value' } }).success,
    ).toBe(false);
    expect(
      updateSettingsRequestSchema.safeParse({ notifications: { arbitrary: true } }).success,
    ).toBe(false);
  });

  it('rejects empty updates', () => {
    expect(updateSettingsRequestSchema.safeParse({}).success).toBe(false);
  });
});
