import { describe, expect, it } from 'vitest';
import { DatasetChecksum } from './checksum.js';

const header = { family: 'DS-P', seed: 1, generatorVersion: '1.0.0' };

describe('DatasetChecksum', () => {
  it('is stable across runs and independent of record key order', () => {
    const a = new DatasetChecksum(header).addJsonRecords('r', [{ b: 1, a: 2 }]).digest();
    const b = new DatasetChecksum(header).addJsonRecords('r', [{ a: 2, b: 1 }]).digest();

    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(b);
  });

  it('detects any change in data, header, record order or section name', () => {
    const base = new DatasetChecksum(header).addJsonRecords('r', [{ a: 1 }, { a: 2 }]).digest();

    expect(new DatasetChecksum(header).addJsonRecords('r', [{ a: 1 }, { a: 3 }]).digest()).not.toBe(
      base,
    );
    expect(new DatasetChecksum(header).addJsonRecords('r', [{ a: 2 }, { a: 1 }]).digest()).not.toBe(
      base,
    );
    expect(new DatasetChecksum(header).addJsonRecords('s', [{ a: 1 }, { a: 2 }]).digest()).not.toBe(
      base,
    );
    expect(
      new DatasetChecksum({ ...header, seed: 2 })
        .addJsonRecords('r', [{ a: 1 }, { a: 2 }])
        .digest(),
    ).not.toBe(base);
    expect(
      new DatasetChecksum({ ...header, generatorVersion: '1.0.1' })
        .addJsonRecords('r', [{ a: 1 }, { a: 2 }])
        .digest(),
    ).not.toBe(base);
  });

  it('frames records so that different record boundaries never collide', () => {
    const split = new DatasetChecksum(header).addJsonRecords('r', ['ab', 'c']).digest();
    const joined = new DatasetChecksum(header).addJsonRecords('r', ['a', 'bc']).digest();
    const merged = new DatasetChecksum(header).addJsonRecords('r', ['abc']).digest();

    expect(new Set([split, joined, merged]).size).toBe(3);
  });

  it('frames sections so that data cannot migrate between sections', () => {
    const a = new DatasetChecksum(header).addJson('x', [1]).addJson('y', []).digest();
    const b = new DatasetChecksum(header).addJson('x', []).addJson('y', [1]).digest();

    expect(a).not.toBe(b);
  });

  it('hashes typed arrays by value and by element type', () => {
    const u32 = new DatasetChecksum(header).addTypedArray('t', new Uint32Array([1, 2, 3])).digest();

    expect(
      new DatasetChecksum(header).addTypedArray('t', new Uint32Array([1, 2, 3])).digest(),
    ).toBe(u32);
    expect(
      new DatasetChecksum(header).addTypedArray('t', new Uint32Array([1, 2, 4])).digest(),
    ).not.toBe(u32);
    expect(
      new DatasetChecksum(header).addTypedArray('t', new Int32Array([1, 2, 3])).digest(),
    ).not.toBe(u32);
    // A view onto part of a larger buffer is hashed by its own bytes only.
    const view = new Uint32Array(new Uint32Array([9, 1, 2, 3, 9]).buffer, 4, 3);

    expect(new DatasetChecksum(header).addTypedArray('t', view).digest()).toBe(u32);
  });

  it('hashes raw bytes and rejects use after finalisation', () => {
    const builder = new DatasetChecksum(header).addBytes('b', new Uint8Array([1, 2, 3]));

    builder.digest();
    expect(() => builder.addBytes('b', new Uint8Array(1))).toThrow(/finalised/);
    expect(() => builder.digest()).toThrow(/finalised/);
  });
});
