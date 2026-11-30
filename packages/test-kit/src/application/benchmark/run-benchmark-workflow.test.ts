import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBenchmarkReport } from '../../core/results/benchmark-report.js';
import { runBenchmark } from '../../infrastructure/benchmark/benchmark-runner.js';
import { ArtifactExistsError } from '../../infrastructure/reporting/json-file.js';
import {
  readBenchmarkReport,
  writeBenchmarkReport,
} from '../../infrastructure/reporting/report-writer.js';
import { completeEnvironment } from '../../testing/fixtures.js';
import { invalid } from '../../testing/invalid.js';
import { prepareAnyDataset } from '../dataset/prepare-dataset.js';
import {
  type BenchmarkWorkflowDependencies,
  runBenchmarkWorkflow,
} from './run-benchmark-workflow.js';

describe('runBenchmarkWorkflow', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-bench-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  const deps = (
    overrides: Partial<BenchmarkWorkflowDependencies> = {},
  ): BenchmarkWorkflowDependencies => ({
    collectEnvironment: () => completeEnvironment(),
    assertOutputsFree: async () => undefined,
    prepareDataset: prepareAnyDataset,
    runBenchmark,
    createReport: createBenchmarkReport,
    writeReport: writeBenchmarkReport,
    ...overrides,
  });

  const base = () => ({
    reportId: 'bench-1',
    outputPath: join(directory, 'report.json'),
    dataset: { family: 'DS-P' as const, seed: 5, options: { recordCount: 40 } },
    benchmark: { name: 'noop', warmupIterations: 1, iterations: 5 },
    operation: () => undefined,
  });

  it('prepares the dataset, runs the benchmark and persists a report that reads back', async () => {
    const report = await runBenchmarkWorkflow(base(), deps());

    expect(report.dataset.metadata.family).toBe('DS-P');
    expect(report.benchmarks[0]?.samplesMs).toHaveLength(5);
    expect(await readBenchmarkReport(join(directory, 'report.json'))).toEqual(report);
  });

  it('works for every dataset family', async () => {
    const small = {
      'DS-G': { nodeCount: 100 },
      'DS-T': { documentCount: 120, queryCount: 7 },
      'DS-A': {
        groups: [{ sizeBytes: 100, count: 2, compressibility: 'mixed' as const }],
        duplicateCount: 1,
      },
      'DS-C': {
        objectSizes: [64],
        objectsPerSize: 1,
        encryptionCount: 10,
        simulatedObjectCount: 3,
      },
      'DS-I': { filesPerCategory: 1 },
    };

    for (const [family, options] of Object.entries(small)) {
      const report = await runBenchmarkWorkflow(
        {
          ...base(),
          outputPath: join(directory, `${family}.json`),
          dataset: invalid({ family, seed: 5, options }),
        },
        deps(),
      );

      expect(report.dataset.metadata.family).toBe(family);
    }
  });

  it('checks outputs first, then runs in order: environment, dataset, benchmark, report', async () => {
    const events: string[] = [];

    await runBenchmarkWorkflow(
      base(),
      deps({
        assertOutputsFree: async () => void events.push('free'),
        collectEnvironment: () => {
          events.push('environment');

          return completeEnvironment();
        },
        prepareDataset: (request) => {
          events.push('dataset');

          return prepareAnyDataset(request);
        },
        runBenchmark: async (operation, options) => {
          events.push('benchmark');

          return runBenchmark(operation, options);
        },
        writeReport: async (report, path) => {
          events.push('write');

          return writeBenchmarkReport(report, path);
        },
      }),
    );
    expect(events).toEqual(['free', 'environment', 'dataset', 'benchmark', 'write']);
  });

  it('refuses to overwrite an existing report, before doing any work', async () => {
    const run = vi.fn<typeof runBenchmark>(runBenchmark);

    await writeFile(join(directory, 'report.json'), 'old');
    await expect(
      runBenchmarkWorkflow(
        base(),
        deps({
          assertOutputsFree: (await import('../../infrastructure/reporting/json-file.js'))
            .assertArtifactPathsFree,
          runBenchmark: run,
        }),
      ),
    ).rejects.toBeInstanceOf(ArtifactExistsError);
    expect(run).not.toHaveBeenCalled();
  });

  it('does not write a report when dataset preparation or the benchmark itself is invalid', async () => {
    await expect(
      runBenchmarkWorkflow(
        { ...base(), dataset: invalid({ family: 'DS-P', seed: 1, options: {} }) },
        deps(),
      ),
    ).rejects.toThrow(TypeError);
    await expect(
      runBenchmarkWorkflow({ ...base(), benchmark: { name: 'x', iterations: 0 } }, deps()),
    ).rejects.toThrow(RangeError);
    await expect(readBenchmarkReport(join(directory, 'report.json'))).rejects.toThrow(/ENOENT/);
  });

  it('records operation failures rather than aborting, and reports an incomplete environment honestly', async () => {
    const report = await runBenchmarkWorkflow(
      {
        ...base(),
        operation: () => {
          throw new Error('always fails');
        },
      },
      deps({ collectEnvironment: () => completeEnvironment({ totalmem: () => 0 }) }),
    );

    expect(report.benchmarks[0]?.operations.failed).toBe(5);
    expect(report.benchmarks[0]?.duration).toBeNull();
    expect(report.validity.usableAsTechnicalResult).toBe(false);
    expect(report.validity.reasons.join('\n')).toMatch(/host\.memory\.totalBytes/);
    expect(report.validity.reasons.join('\n')).toMatch(/no successful measured operation/);
  });
});
