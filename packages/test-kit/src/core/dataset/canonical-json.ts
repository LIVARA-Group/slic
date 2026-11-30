export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

const MAX_DEPTH = 64;

function isPlainObject(value: object): value is Record<string, unknown> {
  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function write(value: unknown, depth: number, path: string): string {
  if (depth > MAX_DEPTH) {
    throw new RangeError(`Canonical JSON nesting exceeds ${MAX_DEPTH} levels at ${path}`);
  }

  if (value === null) {
    return 'null';
  }

  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'string':
      return JSON.stringify(value);
    case 'number':
      if (!Number.isFinite(value)) {
        throw new TypeError(`Canonical JSON cannot represent ${String(value)} at ${path}`);
      }

      // JSON.stringify yields "0" for -0 and shortest round-trip text otherwise.
      return JSON.stringify(value);
    case 'object':
      break;
    default:
      throw new TypeError(`Canonical JSON cannot represent a ${typeof value} at ${path}`);
  }

  if (Array.isArray(value)) {
    const parts: string[] = [];

    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) {
        throw new TypeError(`Canonical JSON cannot represent a sparse array at ${path}[${index}]`);
      }

      parts.push(write(value[index], depth + 1, `${path}[${index}]`));
    }

    return `[${parts.join(',')}]`;
  }

  if (!isPlainObject(value)) {
    throw new TypeError(`Canonical JSON accepts plain objects and arrays only (at ${path})`);
  }

  const parts: string[] = [];

  for (const key of Object.keys(value).sort()) {
    parts.push(`${JSON.stringify(key)}:${write(value[key], depth + 1, `${path}.${key}`)}`);
  }

  return `{${parts.join(',')}}`;
}

/**
 * Deterministic JSON text: object keys are sorted, and values that JSON cannot
 * represent faithfully (undefined, NaN, Infinity, bigint, Date, Map, typed
 * arrays, sparse arrays, class instances) are rejected instead of being
 * silently dropped or coerced. Insertion order never influences the output.
 */
export function canonicalJson(value: unknown): string {
  return write(value, 0, '$');
}
