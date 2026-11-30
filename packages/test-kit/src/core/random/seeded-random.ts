import { createHash } from 'node:crypto';

export const MAX_SEED = 0xffffffff;

/** Seeds are unsigned 32-bit integers: larger values would silently alias smaller ones. */
export function assertValidSeed(seed: number): void {
  if (!Number.isInteger(seed)) {
    throw new TypeError('Seed must be an integer');
  }

  if (seed < 0 || seed > MAX_SEED) {
    throw new RangeError(`Seed must be in [0, ${MAX_SEED}]`);
  }
}

/** Deterministic mulberry32 generator. Not cryptographically secure. */
export class SeededRandom {
  readonly seed: number;
  private state: number;

  constructor(seed: number) {
    assertValidSeed(seed);

    this.seed = seed;
    this.state = seed;
  }

  /** Next raw unsigned 32-bit value. */
  nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;

    let value = this.state;

    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return (value ^ (value >>> 14)) >>> 0;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  integer(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError('Invalid integer range');
    }

    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /** True with the given probability. */
  chance(probability: number): boolean {
    if (!(probability >= 0 && probability <= 1)) {
      throw new RangeError('Probability must be in [0, 1]');
    }

    return this.next() < probability;
  }

  pick<T>(values: readonly T[]): T {
    if (values.length === 0) {
      throw new RangeError('Cannot pick from an empty array');
    }

    const value = values[this.integer(0, values.length - 1)];

    if (value === undefined) {
      throw new RangeError('Failed to select a value');
    }

    return value;
  }

  /** Index drawn according to non-negative weights. */
  weightedIndex(weights: readonly number[]): number {
    let total = 0;

    for (const weight of weights) {
      if (!(weight >= 0) || !Number.isFinite(weight)) {
        throw new RangeError('Weights must be finite and non-negative');
      }

      total += weight;
    }

    if (total <= 0) {
      throw new RangeError('At least one weight must be positive');
    }

    let target = this.next() * total;

    for (const [index, weight] of weights.entries()) {
      target -= weight;

      if (target < 0) {
        return index;
      }
    }

    return weights.length - 1;
  }

  /** Fill a buffer with pseudo-random bytes (incompressible test content). */
  fillBytes(target: Uint8Array): void {
    let offset = 0;

    while (offset + 4 <= target.length) {
      const value = this.nextUint32();

      target[offset] = value & 0xff;
      target[offset + 1] = (value >>> 8) & 0xff;
      target[offset + 2] = (value >>> 16) & 0xff;
      target[offset + 3] = value >>> 24;
      offset += 4;
    }

    if (offset < target.length) {
      let value = this.nextUint32();

      while (offset < target.length) {
        target[offset] = value & 0xff;
        value >>>= 8;
        offset += 1;
      }
    }
  }

  /**
   * An independent generator derived from this seed and a label. Streams for
   * different labels do not shift each other, so adding a record kind to a
   * generator does not change the data of existing kinds.
   */
  fork(label: string): SeededRandom {
    const digest = createHash('sha256').update(`slic-fork/v1:${this.seed}:${label}`).digest();

    return new SeededRandom(digest.readUInt32LE(0));
  }
}
