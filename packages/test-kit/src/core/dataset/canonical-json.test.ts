import { describe, expect, it } from 'vitest';
import { canonicalJson } from './canonical-json.js';

describe('canonicalJson', () => {
  it('is independent of object key insertion order, at every depth', () => {
    const a = { b: 1, a: { y: [1, { d: 1, c: 2 }], x: null } };
    const b = { a: { x: null, y: [1, { c: 2, d: 1 }] }, b: 1 };

    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe('{"a":{"x":null,"y":[1,{"c":2,"d":1}]},"b":1}');
  });

  it('preserves array order', () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });

  it('rejects values JSON cannot represent faithfully instead of dropping them', () => {
    expect(() => canonicalJson({ a: undefined })).toThrow(TypeError);
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(TypeError);
    expect(() => canonicalJson([Number.POSITIVE_INFINITY])).toThrow(TypeError);
    expect(() => canonicalJson({ a: 1n })).toThrow(TypeError);
    expect(() => canonicalJson(new Date(0))).toThrow(TypeError);
    expect(() => canonicalJson(new Map())).toThrow(TypeError);
    expect(() => canonicalJson(new Uint8Array(1))).toThrow(TypeError);
    expect(() => canonicalJson(() => 1)).toThrow(TypeError);
    const sparse: unknown[] = [];

    sparse[2] = 1;
    expect(() => canonicalJson(sparse)).toThrow(TypeError);
  });

  it('rejects excessively deep structures', () => {
    let value: unknown = 1;

    for (let depth = 0; depth < 100; depth += 1) {
      value = [value];
    }

    expect(() => canonicalJson(value)).toThrow(RangeError);
  });

  it('normalises negative zero and escapes strings safely', () => {
    expect(canonicalJson(-0)).toBe('0');
    expect(canonicalJson('a"b\n\u2028')).toBe(JSON.stringify('a"b\n\u2028'));
  });
});
