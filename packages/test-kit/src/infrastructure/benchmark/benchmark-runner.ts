import { memoryUsage } from 'node:process';
import type {
  BenchmarkCacheState,
  BenchmarkFailure,
  BenchmarkMemoryDelta,
  BenchmarkMemorySnapshot,
  BenchmarkResult,
  MemoryProbe,
} from '../../core/benchmark/benchmark-result.js';
import { calculateStatistics } from '../../core/benchmark/statistics.js';

export interface BenchmarkOperationContext {
  phase: 'warmup' | 'measured';
  /** Zero-based iteration within the phase. */
  iteration: number;
  /** Zero-based worker within the iteration (0..concurrency-1). */
  worker: number;
}

export type BenchmarkOperation = (context: BenchmarkOperationContext) => void | Promise<void>;

export interface BenchmarkOptions {
  name: string;
  /** Default 5. Must be 0 for `cold` runs and at least 1 for `warm` runs. */
  warmupIterations?: number;
  /** Default 30 (POC method: at least 30 runs per scenario). */
  iterations?: number;
  /** Operations started together in every iteration. Default 1. */
  concurrency?: number;
  /** Default `not-applicable`. */
  cacheState?: BenchmarkCacheState;
  /**
   * Puts the system under test into a cold state (for example reopening the
   * database or dropping an in-process cache). Required for `cold`: the runner
   * cannot clear operating-system or browser caches itself.
   */
  resetCache?: () => void | Promise<void>;
  /** `continue` (default) records failures and keeps going; `abort` stops after the first failing iteration. */
  onFailure?: 'continue' | 'abort';
  /** Memory sampling adapter. Default: Node.js process snapshot. */
  memoryProbe?: MemoryProbe;
  /** Monotonic millisecond clock. Default: `performance.now`. */
  clock?: () => number;
}

export function createNodeMemoryProbe(): MemoryProbe {
  return {
    measurement: {
      method: 'node:process.memoryUsage',
      scope: 'process-snapshot-before-and-after',
      runtime: 'node',
    },
    sample() {
      const usage = memoryUsage();

      return {
        rss: usage.rss,
        heapTotal: usage.heapTotal,
        heapUsed: usage.heapUsed,
        external: usage.external,
        arrayBuffers: usage.arrayBuffers,
      };
    },
  };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function assertCount(name: string, value: number, minimum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new RangeError(
      `${name} must be ${minimum === 0 ? 'a non-negative' : 'a positive'} safe integer`,
    );
  }
}

function delta(
  before: BenchmarkMemorySnapshot,
  after: BenchmarkMemorySnapshot,
): BenchmarkMemoryDelta {
  return Object.fromEntries(
    Object.keys(after).map((key) => [key, (after[key] ?? 0) - (before[key] ?? 0)]),
  );
}

function maxOf(values: readonly BenchmarkMemorySnapshot[]): BenchmarkMemorySnapshot {
  const result: Record<string, number> = {};

  for (const snapshot of values) {
    for (const [key, value] of Object.entries(snapshot)) {
      result[key] = Math.max(result[key] ?? Number.NEGATIVE_INFINITY, value);
    }
  }

  return result;
}

export async function runBenchmark(
  operation: BenchmarkOperation,
  options: BenchmarkOptions,
): Promise<BenchmarkResult> {
  const warmupIterations = options.warmupIterations ?? 5;
  const iterations = options.iterations ?? 30;
  const concurrency = options.concurrency ?? 1;
  const cacheState = options.cacheState ?? 'not-applicable';
  const onFailure = options.onFailure ?? 'continue';
  const probe = options.memoryProbe ?? createNodeMemoryProbe();
  const clock = options.clock ?? (() => performance.now());

  assertCount('warmupIterations', warmupIterations, 0);
  assertCount('iterations', iterations, 1);
  assertCount('concurrency', concurrency, 1);

  if (cacheState === 'cold') {
    if (!options.resetCache) {
      throw new TypeError(
        'A cold benchmark requires a resetCache hook: the runner cannot clear OS, browser or application caches itself',
      );
    }

    if (warmupIterations !== 0) {
      throw new RangeError('A cold benchmark must not use warm-up iterations');
    }
  }

  if (cacheState === 'warm' && warmupIterations < 1) {
    throw new RangeError('A warm benchmark requires at least one warm-up iteration');
  }

  const failures: BenchmarkFailure[] = [];
  const startedAt = new Date().toISOString();
  let aborted = false;

  const runIteration = async (
    phase: 'warmup' | 'measured',
    iteration: number,
  ): Promise<{ latencies: number[]; failed: number }> => {
    const latencies: number[] = [];
    let failed = 0;

    await Promise.all(
      Array.from({ length: concurrency }, async (_, worker) => {
        const start = clock();

        try {
          await operation({ phase, iteration, worker });
          latencies.push(clock() - start);
        } catch (error) {
          failed += 1;
          failures.push({ phase, iteration, worker, message: describe(error) });
        }
      }),
    );

    return { latencies, failed };
  };

  for (let iteration = 0; iteration < warmupIterations && !aborted; iteration += 1) {
    const { failed } = await runIteration('warmup', iteration);

    aborted = failed > 0 && onFailure === 'abort';
  }

  let memoryMeasurement = probe.measurement;
  let memoryBefore: BenchmarkMemorySnapshot = {};
  let memoryAfter: BenchmarkMemorySnapshot = {};
  const observed: BenchmarkMemorySnapshot[] = [];
  let memoryIteration = 0;

  const sampleMemory = async (): Promise<BenchmarkMemorySnapshot> => {
    if (memoryMeasurement.runtime === 'unavailable') {
      return {};
    }

    try {
      return await probe.sample();
    } catch (error) {
      memoryMeasurement = { ...probe.measurement, runtime: 'unavailable' };
      failures.push({
        phase: 'memory',
        iteration: memoryIteration,
        worker: null,
        message: describe(error),
      });

      return {};
    }
  };

  memoryBefore = await sampleMemory();
  observed.push(memoryBefore);

  const samples: number[] = [];
  const batchSamples: number[] = [];
  let attempted = 0;
  let succeeded = 0;
  let failedOperations = 0;
  let measuredWallMs = 0;

  for (let iteration = 0; iteration < iterations && !aborted; iteration += 1) {
    memoryIteration = iteration;

    if (cacheState === 'cold' && options.resetCache) {
      try {
        await options.resetCache();
      } catch (error) {
        failures.push({ phase: 'cache-reset', iteration, worker: null, message: describe(error) });
        aborted = onFailure === 'abort';
        continue;
      }
    }

    const start = clock();
    const { latencies, failed } = await runIteration('measured', iteration);
    const wall = clock() - start;

    batchSamples.push(wall);
    measuredWallMs += wall;
    samples.push(...latencies);
    attempted += concurrency;
    succeeded += latencies.length;
    failedOperations += failed;
    observed.push(await sampleMemory());
    aborted = failed > 0 && onFailure === 'abort';
  }

  memoryAfter = await sampleMemory();
  observed.push(memoryAfter);

  return {
    name: options.name,
    warmupIterations,
    iterations,
    concurrency,
    cacheState,
    startedAt,
    completedAt: new Date().toISOString(),
    samplesMs: samples,
    batchSamplesMs: batchSamples,
    duration: samples.length > 0 ? calculateStatistics(samples) : null,
    operationsPerSecond:
      succeeded > 0 && measuredWallMs > 0 ? (succeeded * 1000) / measuredWallMs : null,
    operations: { attempted, succeeded, failed: failedOperations },
    failures,
    aborted,
    memoryMeasurement,
    memoryBefore,
    memoryAfter,
    memoryDelta: delta(memoryBefore, memoryAfter),
    memoryObservedMax: maxOf(observed),
  };
}
