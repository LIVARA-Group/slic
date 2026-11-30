import type { SeededRandom } from '../../core/random/seeded-random.js';

/**
 * Splits `total` across categories in proportion to `weights` so that the parts
 * are non-negative integers that sum to exactly `total` (largest remainder
 * method; ties go to the earlier category).
 */
export function apportion(total: number, weights: readonly number[]): number[] {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError('total must be a non-negative safe integer');
  }

  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);

  if (weights.length === 0 || !(weightSum > 0) || weights.some((weight) => !(weight >= 0))) {
    throw new RangeError('weights must be non-negative with a positive sum');
  }

  const exact = weights.map((weight) => (total * weight) / weightSum);
  const parts = exact.map((value) => Math.floor(value));
  let remaining = total - parts.reduce((sum, part) => sum + part, 0);

  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (const { index } of byRemainder) {
    if (remaining <= 0) break;

    parts[index] = (parts[index] ?? 0) + 1;
    remaining -= 1;
  }

  return parts;
}

/** Samples integers in [min, max] with probability proportional to rank^-exponent. */
export class ZipfSampler {
  private readonly cumulative: number[];

  constructor(
    readonly min: number,
    readonly max: number,
    readonly exponent: number,
  ) {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) {
      throw new RangeError('Zipf range must be integers with 1 <= min <= max');
    }

    if (!Number.isFinite(exponent) || exponent < 0) {
      throw new RangeError('Zipf exponent must be a finite non-negative number');
    }

    let total = 0;

    this.cumulative = [];

    for (let value = min; value <= max; value += 1) {
      total += (value - min + 1) ** -exponent;
      this.cumulative.push(total);
    }
  }

  sample(random: SeededRandom): number {
    const total = this.cumulative[this.cumulative.length - 1] ?? 1;
    const target = random.next() * total;
    let low = 0;
    let high = this.cumulative.length - 1;

    while (low < high) {
      const middle = (low + high) >>> 1;

      if ((this.cumulative[middle] ?? 0) > target) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }

    return this.min + low;
  }
}

export interface NumericSummary {
  min: number;
  max: number;
  mean: number;
  total: number;
}

export function summarize(values: readonly number[]): NumericSummary {
  if (values.length === 0) {
    return { min: 0, max: 0, mean: 0, total: 0 };
  }

  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let total = 0;

  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;

    total += value;
  }

  return { min, max, mean: total / values.length, total };
}

export function countBy<T>(items: Iterable<T>, key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const item of items) {
    const name = key(item);

    counts[name] = (counts[name] ?? 0) + 1;
  }

  return counts;
}

/** Adds `prefix.<key>` entries for every count. */
export function prefixed(prefix: string, counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(counts).map(([key, value]) => [`${prefix}.${key}`, value]),
  );
}

export function padId(prefix: string, index: number): string {
  return `${prefix}_${String(index + 1).padStart(6, '0')}`;
}

const SYLLABLE_ONSETS = ['b', 'd', 'f', 'g', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z'];
const SYLLABLE_NUCLEI = ['a', 'e', 'i', 'o', 'u'];

/** Pronounceable pseudo-word of the given syllable count (ASCII, lower case). */
export function pseudoWord(random: SeededRandom, syllables: number): string {
  let word = '';

  for (let index = 0; index < syllables; index += 1) {
    word += random.pick(SYLLABLE_ONSETS) + random.pick(SYLLABLE_NUCLEI);
  }

  return word;
}

export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
