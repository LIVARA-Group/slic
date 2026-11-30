import { describe, expect, it } from 'vitest';
import { MAX_SEED, SeededRandom } from './seeded-random.js';

describe('SeededRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const first = new SeededRandom(42);
    const second = new SeededRandom(42);

    const firstSequence = Array.from({ length: 10 }, () => first.next());
    const secondSequence = Array.from({ length: 10 }, () => second.next());

    expect(firstSequence).toEqual(secondSequence);
  });

  it('produces different sequences for different seeds', () => {
    const first = new SeededRandom(42);
    const second = new SeededRandom(99);

    expect(first.next()).not.toBe(second.next());
  });

  it('returns integers within the requested range', () => {
    const random = new SeededRandom(42);

    for (let index = 0; index < 100; index++) {
      const value = random.integer(5, 10);

      expect(value).toBeGreaterThanOrEqual(5);
      expect(value).toBeLessThanOrEqual(10);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it('rejects invalid seeds', () => {
    expect(() => new SeededRandom(1.5)).toThrow(TypeError);
    expect(() => new SeededRandom(Number.NaN)).toThrow(TypeError);
  });

  it('rejects seeds that would alias another seed after 32-bit wrapping', () => {
    expect(() => new SeededRandom(-1)).toThrow(RangeError);
    expect(() => new SeededRandom(MAX_SEED + 1)).toThrow(RangeError);
    expect(new SeededRandom(0).next()).not.toBe(new SeededRandom(MAX_SEED).next());
  });

  it('rejects empty arrays', () => {
    const random = new SeededRandom(42);

    expect(() => random.pick([])).toThrow(RangeError);
  });

  it('draws weighted indices in proportion to their weights', () => {
    const random = new SeededRandom(7);
    const counts = [0, 0, 0];

    for (let index = 0; index < 20_000; index++) {
      const picked = random.weightedIndex([1, 0, 3]);

      counts[picked] = (counts[picked] ?? 0) + 1;
    }

    const [low = 0, none = 0, high = 0] = counts;

    expect(none).toBe(0);
    expect(high / low).toBeGreaterThan(2.7);
    expect(high / low).toBeLessThan(3.3);
    expect(() => random.weightedIndex([0, 0])).toThrow(RangeError);
    expect(() => random.weightedIndex([1, -1])).toThrow(RangeError);
  });

  it('fills buffers deterministically, including non-multiple-of-four lengths', () => {
    const a = new Uint8Array(1023);
    const b = new Uint8Array(1023);

    new SeededRandom(5).fillBytes(a);
    new SeededRandom(5).fillBytes(b);

    expect(a).toEqual(b);
    expect(new Set(a).size).toBeGreaterThan(200);
  });

  it('forks independent, reproducible sub-streams', () => {
    const root = new SeededRandom(2026);

    expect(root.fork('notes').next()).toBe(new SeededRandom(2026).fork('notes').next());
    expect(root.fork('notes').next()).not.toBe(root.fork('entities').next());
    expect(root.fork('notes').next()).not.toBe(new SeededRandom(2027).fork('notes').next());

    // Forking never consumes the parent stream.
    const before = new SeededRandom(2026).next();
    const parent = new SeededRandom(2026);

    parent.fork('anything');
    expect(parent.next()).toBe(before);
  });
});
