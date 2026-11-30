import type { BenchmarkStatistics } from './statistics.js';

/**
 * - `warm`: measured after warm-up iterations on a populated cache.
 * - `cold`: every measured iteration is preceded by a cache reset supplied by the caller.
 * - `not-applicable`: caching is irrelevant to the operation.
 */
export type BenchmarkCacheState = 'warm' | 'cold' | 'not-applicable';

/** Byte counts keyed by the names the measurement method reports. */
export type BenchmarkMemorySnapshot = Readonly<Record<string, number>>;
export type BenchmarkMemoryDelta = Readonly<Record<string, number>>;

/**
 * What was measured and how. A Node.js process snapshot (`runtime: 'node'`) is
 * not a browser measurement and must never be reported as one; browser
 * adapters declare their own method (for example
 * `performance.measureUserAgentSpecificMemory`) and scope.
 */
export interface BenchmarkMemoryMeasurement {
  method: string;
  scope: string;
  runtime: 'node' | 'browser' | 'other' | 'unavailable';
}

/** Adapter that samples memory in whichever runtime executes the operation. */
export interface MemoryProbe {
  measurement: BenchmarkMemoryMeasurement;
  sample(): BenchmarkMemorySnapshot | Promise<BenchmarkMemorySnapshot>;
}

export interface BenchmarkFailure {
  phase: 'warmup' | 'measured' | 'cache-reset' | 'memory';
  /** Zero-based iteration within the phase. */
  iteration: number;
  /** Worker index within the iteration, or null when not applicable. */
  worker: number | null;
  message: string;
}

export interface BenchmarkOperationCounts {
  attempted: number;
  succeeded: number;
  failed: number;
}

export interface BenchmarkResult {
  name: string;
  warmupIterations: number;
  iterations: number;
  concurrency: number;
  cacheState: BenchmarkCacheState;
  startedAt: string;
  completedAt: string;
  /** Latency of every successful measured operation, in milliseconds (the raw samples). */
  samplesMs: number[];
  /** Wall time of each measured iteration (all workers), in milliseconds. */
  batchSamplesMs: number[];
  /** Statistics over `samplesMs`; null when no operation succeeded. */
  duration: BenchmarkStatistics | null;
  /** Successful measured operations per second of measured wall time; null when not computable. */
  operationsPerSecond: number | null;
  operations: BenchmarkOperationCounts;
  failures: BenchmarkFailure[];
  /** True when execution stopped early because `onFailure` was `abort`. */
  aborted: boolean;
  memoryMeasurement: BenchmarkMemoryMeasurement;
  memoryBefore: BenchmarkMemorySnapshot;
  memoryAfter: BenchmarkMemorySnapshot;
  memoryDelta: BenchmarkMemoryDelta;
  /** Largest value observed at iteration boundaries per key. Not a true peak. */
  memoryObservedMax: BenchmarkMemorySnapshot;
}
