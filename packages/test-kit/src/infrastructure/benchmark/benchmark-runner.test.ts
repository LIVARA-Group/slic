import { describe, expect, it, vi } from 'vitest';
import type { MemoryProbe } from '../../core/benchmark/benchmark-result.js';
import { createNodeMemoryProbe, runBenchmark } from './benchmark-runner.js';

/** A clock the test advances explicitly, so latencies are exact. */
function manualClock() {
  let now = 0;

  return {
    clock: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('runBenchmark', () => {
  describe('warm-up and iterations', () => {
    it('executes warm-up and measured iterations and records raw samples only for measured ones', async () => {
      const operation = vi.fn<() => void>();

      const result = await runBenchmark(operation, {
        name: 'test-operation',
        warmupIterations: 3,
        iterations: 5,
      });

      expect(operation).toHaveBeenCalledTimes(8);
      expect(result.name).toBe('test-operation');
      expect(result.warmupIterations).toBe(3);
      expect(result.iterations).toBe(5);
      expect(result.samplesMs).toHaveLength(5);
      expect(result.batchSamplesMs).toHaveLength(5);
      expect(result.duration?.samples).toBe(5);
      expect(result.samplesMs.every((sample) => sample >= 0)).toBe(true);
      expect(result.operations).toEqual({ attempted: 5, succeeded: 5, failed: 0 });
    });

    it('supports zero warm-up iterations', async () => {
      const operation = vi.fn<() => void>();

      await runBenchmark(operation, { name: 'no-warmup', warmupIterations: 0, iterations: 3 });

      expect(operation).toHaveBeenCalledTimes(3);
    });

    it('defaults to 5 warm-up and 30 measured iterations', async () => {
      const operation = vi.fn<() => void>();
      const result = await runBenchmark(operation, { name: 'defaults' });

      expect(operation).toHaveBeenCalledTimes(35);
      expect(result.samplesMs).toHaveLength(30);
    });

    it('tells the operation which phase, iteration and worker it is running in', async () => {
      const seen: string[] = [];

      await runBenchmark(
        ({ phase, iteration, worker }) => void seen.push(`${phase}:${iteration}:${worker}`),
        {
          name: 'context',
          warmupIterations: 1,
          iterations: 2,
          concurrency: 2,
        },
      );

      expect(seen.sort()).toEqual([
        'measured:0:0',
        'measured:0:1',
        'measured:1:0',
        'measured:1:1',
        'warmup:0:0',
        'warmup:0:1',
      ]);
    });

    it.each([
      ['iterations 0', { iterations: 0 }],
      ['iterations fractional', { iterations: 1.5 }],
      ['concurrency 0', { concurrency: 0 }],
      ['concurrency negative', { concurrency: -1 }],
      ['warm-up negative', { warmupIterations: -1 }],
      ['warm-up NaN', { warmupIterations: Number.NaN }],
    ])('rejects %s', async (_name, options) => {
      await expect(runBenchmark(() => undefined, { name: 'invalid', ...options })).rejects.toThrow(
        RangeError,
      );
    });
  });

  describe('concurrency', () => {
    it('runs operations concurrently within each iteration and records one sample per operation', async () => {
      let active = 0;
      let maximumActive = 0;

      const result = await runBenchmark(
        async () => {
          active += 1;
          maximumActive = Math.max(maximumActive, active);
          await Promise.resolve();
          active -= 1;
        },
        { name: 'concurrent-operation', warmupIterations: 0, iterations: 2, concurrency: 3 },
      );

      expect(maximumActive).toBe(3);
      expect(result.concurrency).toBe(3);
      expect(result.samplesMs).toHaveLength(6);
      expect(result.batchSamplesMs).toHaveLength(2);
      expect(result.operations).toEqual({ attempted: 6, succeeded: 6, failed: 0 });
    });

    it('computes throughput from successful operations and measured wall time', async () => {
      const time = manualClock();
      const result = await runBenchmark(() => time.advance(10), {
        name: 'throughput',
        warmupIterations: 0,
        iterations: 4,
        concurrency: 2,
        clock: time.clock,
      });

      // 4 iterations x 2 ops. The two workers run back to back on the manual clock: wall 20 ms per iteration.
      expect(result.batchSamplesMs).toEqual([20, 20, 20, 20]);
      expect(result.operationsPerSecond).toBeCloseTo((8 * 1000) / 80, 10);
    });
  });

  describe('statistics and percentiles', () => {
    it('reports exact p50/p95/p99 over per-operation latencies', async () => {
      const time = manualClock();
      let call = 0;

      const result = await runBenchmark(
        () => {
          call += 1;
          time.advance(call);
        },
        {
          name: 'known-latencies',
          warmupIterations: 0,
          iterations: 100,
          clock: time.clock,
        },
      );

      expect(result.samplesMs).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
      expect(result.duration).toMatchObject({ samples: 100, min: 1, max: 100, mean: 50.5 });
      expect(result.duration?.p50).toBeCloseTo(50.5, 10);
      expect(result.duration?.median).toBe(result.duration?.p50);
      expect(result.duration?.p95).toBeCloseTo(95.05, 10);
      expect(result.duration?.p99).toBeCloseTo(99.01, 10);
    });

    it('does not let warm-up latencies leak into the samples', async () => {
      const time = manualClock();

      const result = await runBenchmark(
        ({ phase }) => time.advance(phase === 'warmup' ? 1000 : 2),
        { name: 'warmup-excluded', warmupIterations: 3, iterations: 4, clock: time.clock },
      );

      expect(result.samplesMs).toEqual([2, 2, 2, 2]);
    });
  });

  describe('failure capture', () => {
    it('records failed operations, keeps running and excludes them from latency samples', async () => {
      const result = await runBenchmark(
        ({ phase, iteration }) => {
          if (phase === 'measured' && iteration % 2 === 1) throw new Error(`boom ${iteration}`);
        },
        { name: 'flaky', warmupIterations: 0, iterations: 6 },
      );

      expect(result.operations).toEqual({ attempted: 6, succeeded: 3, failed: 3 });
      expect(result.samplesMs).toHaveLength(3);
      expect(result.failures.map((f) => [f.phase, f.iteration, f.message])).toEqual([
        ['measured', 1, 'boom 1'],
        ['measured', 3, 'boom 3'],
        ['measured', 5, 'boom 5'],
      ]);
      expect(result.aborted).toBe(false);
    });

    it('captures failures per worker, including rejected promises and non-Error throws', async () => {
      const result = await runBenchmark(
        async ({ worker }) => {
          if (worker === 1) throw 'plain string';

          if (worker === 2) await Promise.reject(new Error('async failure'));
        },
        { name: 'workers', warmupIterations: 0, iterations: 1, concurrency: 3 },
      );

      expect(result.operations).toEqual({ attempted: 3, succeeded: 1, failed: 2 });
      expect(
        result.failures
          .map((f) => [f.worker, f.message])
          .sort((a, b) => Number(a[0]) - Number(b[0])),
      ).toEqual([
        [1, 'plain string'],
        [2, 'async failure'],
      ]);
    });

    it('records warm-up failures under the warm-up phase without counting them as measured', async () => {
      const result = await runBenchmark(
        ({ phase }) => {
          if (phase === 'warmup') throw new Error('cold start');
        },
        { name: 'warmup-failure', warmupIterations: 2, iterations: 2 },
      );

      expect(result.failures.map((f) => f.phase)).toEqual(['warmup', 'warmup']);
      expect(result.operations).toEqual({ attempted: 2, succeeded: 2, failed: 0 });
    });

    it('stops after the first failing iteration when asked to abort', async () => {
      const operation = vi.fn<(c: { iteration: number }) => void>(({ iteration }) => {
        if (iteration === 2) throw new Error('stop');
      });

      const result = await runBenchmark(operation, {
        name: 'abort',
        warmupIterations: 0,
        iterations: 10,
        onFailure: 'abort',
      });

      expect(operation).toHaveBeenCalledTimes(3);
      expect(result.aborted).toBe(true);
      expect(result.operations.attempted).toBe(3);
    });

    it('stops during warm-up when asked to abort, running no measured iterations', async () => {
      const result = await runBenchmark(
        () => {
          throw new Error('x');
        },
        { name: 'abort-warmup', warmupIterations: 3, iterations: 5, onFailure: 'abort' },
      );

      expect(result.aborted).toBe(true);
      expect(result.operations.attempted).toBe(0);
      expect(result.duration).toBeNull();
    });

    it('has no statistics or throughput when every operation fails, but still reports the failures', async () => {
      const result = await runBenchmark(
        () => {
          throw new Error('always');
        },
        { name: 'all-fail', warmupIterations: 0, iterations: 3 },
      );

      expect(result.duration).toBeNull();
      expect(result.operationsPerSecond).toBeNull();
      expect(result.samplesMs).toEqual([]);
      expect(result.failures).toHaveLength(3);
      expect(result.operations).toEqual({ attempted: 3, succeeded: 0, failed: 3 });
    });
  });

  describe('cache state', () => {
    it('cold runs reset the cache before every measured iteration and never during warm-up', async () => {
      const order: string[] = [];

      const result = await runBenchmark(() => void order.push('op'), {
        name: 'cold',
        cacheState: 'cold',
        warmupIterations: 0,
        iterations: 3,
        resetCache: () => void order.push('reset'),
      });

      expect(order).toEqual(['reset', 'op', 'reset', 'op', 'reset', 'op']);
      expect(result.cacheState).toBe('cold');
    });

    it('does not count cache-reset time in the latency samples', async () => {
      const time = manualClock();

      const result = await runBenchmark(() => time.advance(3), {
        name: 'cold-timing',
        cacheState: 'cold',
        warmupIterations: 0,
        iterations: 2,
        resetCache: () => time.advance(500),
        clock: time.clock,
      });

      expect(result.samplesMs).toEqual([3, 3]);
      expect(result.batchSamplesMs).toEqual([3, 3]);
    });

    it('refuses a cold label without a way to go cold, or with warm-up', async () => {
      await expect(
        runBenchmark(() => undefined, { name: 'x', cacheState: 'cold', warmupIterations: 0 }),
      ).rejects.toThrow(/resetCache/);
      await expect(
        runBenchmark(() => undefined, {
          name: 'x',
          cacheState: 'cold',
          warmupIterations: 2,
          resetCache: () => undefined,
        }),
      ).rejects.toThrow(/warm-up/);
    });

    it('refuses a warm label without warm-up', async () => {
      await expect(
        runBenchmark(() => undefined, { name: 'x', cacheState: 'warm', warmupIterations: 0 }),
      ).rejects.toThrow(/warm-up/);
      await expect(
        runBenchmark(() => undefined, {
          name: 'x',
          cacheState: 'warm',
          warmupIterations: 1,
          iterations: 1,
        }),
      ).resolves.toMatchObject({ cacheState: 'warm' });
    });

    it('records a failed cache reset and skips that iteration', async () => {
      let resets = 0;
      const operation = vi.fn<() => void>();

      const result = await runBenchmark(operation, {
        name: 'reset-failure',
        cacheState: 'cold',
        warmupIterations: 0,
        iterations: 3,
        resetCache: () => {
          resets += 1;

          if (resets === 2) throw new Error('cannot reset');
        },
      });

      expect(operation).toHaveBeenCalledTimes(2);
      expect(result.failures).toEqual([
        { phase: 'cache-reset', iteration: 1, worker: null, message: 'cannot reset' },
      ]);
    });
  });

  describe('memory measurement', () => {
    it('declares the Node.js process method and scope by default, never a browser one', async () => {
      const result = await runBenchmark(() => undefined, {
        name: 'meta',
        warmupIterations: 0,
        iterations: 1,
      });

      expect(result.memoryMeasurement).toEqual({
        method: 'node:process.memoryUsage',
        scope: 'process-snapshot-before-and-after',
        runtime: 'node',
      });
      expect(createNodeMemoryProbe().measurement.runtime).toBe('node');
    });

    it('captures before/after snapshots, their delta and the observed maximum', async () => {
      const kept: unknown[] = [];
      const result = await runBenchmark(() => void kept.push(new Array(10_000).fill('x')), {
        name: 'memory',
        warmupIterations: 1,
        iterations: 3,
      });

      expect(result.memoryBefore.rss).toBeGreaterThan(0);
      expect(result.memoryAfter.rss).toBeGreaterThan(0);

      for (const key of ['rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers']) {
        expect(result.memoryDelta[key]).toBe(
          (result.memoryAfter[key] ?? 0) - (result.memoryBefore[key] ?? 0),
        );
        expect(result.memoryObservedMax[key]).toBeGreaterThanOrEqual(
          Math.max(result.memoryBefore[key] ?? 0, result.memoryAfter[key] ?? 0),
        );
      }
    });

    it('accepts a browser-style probe and reports its own method and scope', async () => {
      let bytes = 1_000;
      const probe: MemoryProbe = {
        measurement: {
          method: 'performance.measureUserAgentSpecificMemory',
          scope: 'browser-agent',
          runtime: 'browser',
        },
        sample: async () => {
          bytes += 100;

          return { bytes };
        },
      };

      const result = await runBenchmark(() => undefined, {
        name: 'browser-probe',
        warmupIterations: 0,
        iterations: 2,
        memoryProbe: probe,
      });

      expect(result.memoryMeasurement).toEqual(probe.measurement);
      expect(result.memoryBefore).toEqual({ bytes: 1_100 });
      expect(result.memoryAfter).toEqual({ bytes: 1_400 });
      expect(result.memoryDelta).toEqual({ bytes: 300 });
      expect(result.memoryObservedMax).toEqual({ bytes: 1_400 });
      expect(Object.keys(result.memoryBefore)).not.toContain('rss');
    });

    it('marks memory unavailable, records why, and still completes when the probe fails', async () => {
      const probe: MemoryProbe = {
        measurement: {
          method: 'performance.measureUserAgentSpecificMemory',
          scope: 'browser-agent',
          runtime: 'browser',
        },
        sample: () => {
          throw new Error('not cross-origin isolated');
        },
      };

      const result = await runBenchmark(() => undefined, {
        name: 'no-memory',
        warmupIterations: 0,
        iterations: 2,
        memoryProbe: probe,
      });

      expect(result.memoryMeasurement.runtime).toBe('unavailable');
      expect(result.memoryBefore).toEqual({});
      expect(result.memoryDelta).toEqual({});
      expect(result.failures.some((f) => f.phase === 'memory' && /isolated/.test(f.message))).toBe(
        true,
      );
      expect(result.samplesMs).toHaveLength(2);
    });
  });
});
