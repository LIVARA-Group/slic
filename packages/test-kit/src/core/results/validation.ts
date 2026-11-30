import type { BenchmarkResult } from '../benchmark/benchmark-result.js';
import { calculateStatistics } from '../benchmark/statistics.js';
import { defined } from '../util/defined.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumberArray(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item) && item >= 0)
  );
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function sameNumber(a: unknown, b: unknown): boolean {
  return (
    typeof a === 'number' &&
    typeof b === 'number' &&
    Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
  );
}

function isNumberValue(value: unknown): value is number {
  return typeof value === 'number';
}

/** Type guard: true when `value` passes {@link validateBenchmarkResult}. */
export function isBenchmarkResult(value: unknown): value is BenchmarkResult {
  return validateBenchmarkResult(value).length === 0;
}

function numericRecord(value: unknown): value is Record<string, number> {
  return (
    isRecord(value) &&
    Object.values(value).every((item) => typeof item === 'number' && Number.isFinite(item))
  );
}

/** Checks a benchmark result for structure and internal consistency; statistics are recomputed from the raw samples. */
export function validateBenchmarkResult(value: unknown, label = 'benchmark'): string[] {
  if (!isRecord(value)) return [`${label} must be an object`];

  const issues: string[] = [];
  const fail = (message: string): void => void issues.push(`${label}: ${message}`);

  if (typeof value.name !== 'string' || value.name.length === 0)
    fail('name must be a non-empty string');

  if (!isCount(value.warmupIterations)) fail('warmupIterations must be a non-negative integer');

  if (!isCount(value.iterations) || value.iterations < 1)
    fail('iterations must be a positive integer');

  if (!isCount(value.concurrency) || value.concurrency < 1)
    fail('concurrency must be a positive integer');

  if (!['warm', 'cold', 'not-applicable'].includes(String(value.cacheState)))
    fail('cacheState is invalid');

  if (value.cacheState === 'cold' && value.warmupIterations !== 0)
    fail('a cold run cannot have warm-up iterations');

  if (value.cacheState === 'warm' && value.warmupIterations === 0)
    fail('a warm run needs warm-up iterations');

  for (const key of ['startedAt', 'completedAt'] as const) {
    const timestamp = value[key];

    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp)))
      fail(`${key} must be an ISO timestamp`);
  }

  if (!isNumberArray(value.samplesMs)) fail('samplesMs must be non-negative finite numbers');

  if (!isNumberArray(value.batchSamplesMs))
    fail('batchSamplesMs must be non-negative finite numbers');

  const operations = isRecord(value.operations) ? value.operations : null;

  if (
    !operations ||
    !isCount(operations.attempted) ||
    !isCount(operations.succeeded) ||
    !isCount(operations.failed)
  ) {
    fail('operations must have attempted, succeeded and failed counts');
  } else {
    if (operations.attempted !== operations.succeeded + operations.failed)
      fail('attempted must equal succeeded + failed');

    if (isNumberArray(value.samplesMs) && value.samplesMs.length !== operations.succeeded) {
      fail('samplesMs length must equal the number of successful operations');
    }

    if (
      isCount(value.concurrency) &&
      isCount(value.iterations) &&
      isNumberArray(value.batchSamplesMs)
    ) {
      if (operations.attempted !== value.batchSamplesMs.length * value.concurrency) {
        fail('attempted must equal measured iterations x concurrency');
      }

      if (value.batchSamplesMs.length > value.iterations)
        fail('more measured iterations than configured');

      if (
        value.batchSamplesMs.length < value.iterations &&
        value.aborted !== true &&
        !Array.isArray(value.failures)
      ) {
        fail('fewer measured iterations than configured without an abort');
      }
    }
  }

  if (typeof value.aborted !== 'boolean') fail('aborted must be a boolean');

  if (!Array.isArray(value.failures)) {
    fail('failures must be an array');
  } else {
    const measured = value.failures.filter(
      (failure) => isRecord(failure) && failure.phase === 'measured',
    );

    if (
      value.failures.some(
        (failure) =>
          !isRecord(failure) ||
          typeof failure.message !== 'string' ||
          !['warmup', 'measured', 'cache-reset', 'memory'].includes(String(failure.phase)),
      )
    ) {
      fail('every failure needs a valid phase and a message');
    }

    if (operations && isCount(operations.failed) && measured.length !== operations.failed) {
      fail('measured failures must match the failed operation count');
    }
  }

  if (isNumberArray(value.samplesMs)) {
    if (value.samplesMs.length === 0) {
      if (value.duration !== null) fail('duration must be null without samples');

      if (value.operationsPerSecond !== null)
        fail('operationsPerSecond must be null without samples');
    } else if (!isRecord(value.duration)) {
      fail('duration must be recomputable from the samples');
    } else {
      const expected = calculateStatistics(value.samplesMs);

      for (const key of ['samples', 'min', 'max', 'mean', 'median', 'p50', 'p95', 'p99'] as const) {
        if (!sameNumber(value.duration[key], expected[key]))
          fail(`duration.${key} does not match the raw samples`);
      }
    }
  }

  // OPS = (successfulOperations * 1000) / measuredWallMs: counts only non-failed ops
  if (isCount(operations?.succeeded) && isNumberArray(value.batchSamplesMs)) {
    const measuredWallMs = value.batchSamplesMs.reduce((total, sample) => total + sample, 0);

    const expected =
      operations.succeeded > 0 && measuredWallMs > 0
        ? (operations.succeeded * 1000) / measuredWallMs
        : null;

    if (expected === null) {
      if (value.operationsPerSecond !== null) {
        fail('operationsPerSecond must be null without successful operations or measured time');
      }
    } else if (!sameNumber(value.operationsPerSecond, expected)) {
      fail('operationsPerSecond does not match the measured operations and wall time');
    }
  }

  const measurement = isRecord(value.memoryMeasurement) ? value.memoryMeasurement : null;

  if (
    !measurement ||
    typeof measurement.method !== 'string' ||
    typeof measurement.scope !== 'string' ||
    !['node', 'browser', 'other', 'unavailable'].includes(String(measurement.runtime))
  ) {
    fail('memoryMeasurement must declare method, scope and runtime');
  }

  for (const key of ['memoryBefore', 'memoryAfter', 'memoryDelta', 'memoryObservedMax'] as const) {
    if (!numericRecord(value[key])) fail(`${key} must map names to finite numbers`);
  }

  if (
    numericRecord(value.memoryBefore) &&
    numericRecord(value.memoryAfter) &&
    numericRecord(value.memoryDelta)
  ) {
    for (const key of Object.keys(value.memoryAfter)) {
      if (
        !sameNumber(
          value.memoryDelta[key],
          (value.memoryAfter[key] ?? 0) - (value.memoryBefore[key] ?? 0),
        )
      ) {
        fail(`memoryDelta.${key} is inconsistent with the snapshots`);
      }
    }
  }

  if (
    numericRecord(value.memoryBefore) &&
    numericRecord(value.memoryAfter) &&
    numericRecord(value.memoryObservedMax)
  ) {
    for (const key of new Set([
      ...Object.keys(value.memoryBefore),
      ...Object.keys(value.memoryAfter),
    ])) {
      const observedMax = value.memoryObservedMax[key];
      const before = value.memoryBefore[key];
      const after = value.memoryAfter[key];

      if (
        observedMax === undefined ||
        (before !== undefined && observedMax < before) ||
        (after !== undefined && observedMax < after)
      ) {
        fail(`memoryObservedMax.${key} must be at least as large as memoryBefore and memoryAfter`);
      }
    }
  }

  return issues;
}

/** Checks a POC result against the report context and its own runs. */
export function validatePOCResult(
  value: unknown,
  context: { datasetId: string; seed: number; environmentId: string },
  label = 'pocResult',
): string[] {
  if (!isRecord(value)) return [`${label} must be an object`];

  const issues: string[] = [];
  const fail = (message: string): void => void issues.push(`${label}: ${message}`);

  for (const key of ['poc_id', 'scenario', 'candidate', 'raw_uri'] as const) {
    if (typeof value[key] !== 'string' || defined(value[key]).trim().length === 0)
      fail(`${key} must be a non-empty string`);
  }

  if (value.dataset_id !== context.datasetId)
    fail(`dataset_id ${String(value.dataset_id)} does not match the report dataset`);

  if (value.seed !== context.seed)
    fail(`seed ${String(value.seed)} does not match the report dataset`);

  if (value.environment_manifest_id !== context.environmentId)
    fail('environment_manifest_id does not match the report environment');

  const mix = isRecord(value.operation_mix) ? Object.values(value.operation_mix) : null;

  if (
    !mix ||
    mix.length === 0 ||
    mix.some((ratio) => typeof ratio !== 'number' || !(ratio > 0 && ratio <= 1)) ||
    Math.abs(mix.filter(isNumberValue).reduce((a, b) => a + b, 0) - 1) > 1e-9
  ) {
    fail('operation_mix must be positive ratios summing to 1');
  }

  if (!Array.isArray(value.runs) || value.runs.length === 0) {
    fail('runs must be a non-empty array');

    return issues;
  }

  for (const [index, run] of value.runs.entries()) {
    issues.push(...validateBenchmarkResult(run, `${label}.runs[${index}]`));
  }

  if (issues.length > 0) return issues;

  const runs = value.runs.filter(isBenchmarkResult);
  const samples = runs.flatMap((run) => run.samplesMs);

  if (samples.length === 0) {
    if (value.percentiles !== null) fail('percentiles must be null when no operation succeeded');
  } else if (isRecord(value.percentiles)) {
    const expected = calculateStatistics(samples);

    for (const [key, actual] of [
      ['p50', expected.median],
      ['p95', expected.p95],
      ['p99', expected.p99],
    ] as const) {
      if (!sameNumber(value.percentiles[key], actual))
        fail(`percentiles.${key} does not match the raw samples`);
    }
  } else {
    fail('percentiles must be present and recomputable from the raw samples');
  }

  const memory =
    isRecord(value.memory) && Array.isArray(value.memory.runs) ? value.memory.runs : null;

  if (!memory || memory.length !== runs.length) {
    fail('memory.runs must have one entry per run');
  }

  const failures = Array.isArray(value.failures) ? value.failures : null;
  const expectedFailures = runs.reduce((total, run) => total + run.failures.length, 0);

  if (!failures || failures.length < expectedFailures) {
    fail('failures must include every failure captured by the runs');
  }

  return issues;
}
