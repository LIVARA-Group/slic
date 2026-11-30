/**
 * Narrows `T | undefined` to `T`, failing loudly instead of asserting.
 * Used where an indexed access is guaranteed by construction, so a violation
 * is a bug that must surface rather than flow on as `undefined`.
 */
export function defined<T>(value: T | undefined, message = 'Expected a defined value'): T {
  if (value === undefined) {
    throw new Error(message);
  }

  return value;
}
