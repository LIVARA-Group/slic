import { describe, expect, it } from 'vitest';
import { calculateStatistics } from './statistics.js';

describe('calculateStatistics', () => {
  it('calculates basic statistics', () => {
    expect(calculateStatistics([1, 2, 3, 4, 5])).toMatchObject({
      samples: 5,
      min: 1,
      max: 5,
      mean: 3,
      median: 3,
      p50: 3,
    });
  });

  it('interpolates percentiles linearly', () => {
    const stats = calculateStatistics(Array.from({ length: 100 }, (_, i) => i + 1));

    expect(stats.p50).toBeCloseTo(50.5, 10);
    expect(stats.p95).toBeCloseTo(95.05, 10);
    expect(stats.p99).toBeCloseTo(99.01, 10);
  });

  it('does not depend on input order and does not mutate the input', () => {
    const input = [5, 1, 4, 2, 3];

    expect(calculateStatistics(input)).toEqual(calculateStatistics([1, 2, 3, 4, 5]));
    expect(input).toEqual([5, 1, 4, 2, 3]);
  });

  it('handles a single sample', () => {
    expect(calculateStatistics([7])).toMatchObject({
      min: 7,
      max: 7,
      mean: 7,
      p50: 7,
      p95: 7,
      p99: 7,
    });
  });

  it('rejects empty input and non-finite samples', () => {
    expect(() => calculateStatistics([])).toThrow(RangeError);
    expect(() => calculateStatistics([1, Number.NaN])).toThrow(RangeError);
    expect(() => calculateStatistics([Number.POSITIVE_INFINITY])).toThrow(RangeError);
  });
});
