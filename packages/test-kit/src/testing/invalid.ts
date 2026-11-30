/**
 * Test-only: produces a value of unspecified type, for tests that must pass
 * deliberately invalid input to a typed API without a type assertion.
 */
export function invalid(value: unknown): ReturnType<typeof JSON.parse> {
  return JSON.parse(JSON.stringify(value));
}
