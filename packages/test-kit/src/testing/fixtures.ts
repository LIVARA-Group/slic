import { prepareDataset } from '../application/dataset/prepare-dataset.js';
import type { BenchmarkResult } from '../core/benchmark/benchmark-result.js';
import type { EnvironmentManifest } from '../core/environment/environment-manifest.js';
import { type BenchmarkReport, createBenchmarkReport } from '../core/results/benchmark-report.js';
import { createPOCResult, type POCResult } from '../core/results/poc-result.js';
import { runBenchmark } from '../infrastructure/benchmark/benchmark-runner.js';
import {
  collectEnvironmentManifest,
  type EnvironmentProbes,
} from '../infrastructure/environment/manifest-collector.js';

/** Test-only helpers. Excluded from the published build. */

export const FIXED_NOW = new Date('2026-11-15T10:00:00.000Z');
export const SHA = 'a'.repeat(40);

export function completeEnvironment(
  overrides: Partial<EnvironmentProbes> = {},
  id = 'env-test-1',
): EnvironmentManifest {
  return collectEnvironmentManifest({
    declared: {
      storageType: 'nvme',
      powerMode: 'plugged-in',
      packageManager: { name: 'pnpm', version: '12.21.0' },
    },
    probes: {
      platform: () => 'linux',
      release: () => '6.1.0-test',
      arch: () => 'x64',
      cpus: () => [{ model: 'Test CPU' }, { model: 'Test CPU' }],
      totalmem: () => 8 * 1024 ** 3,
      freeSpaceBytes: () => 50 * 1024 ** 3,
      run: (_command, args) => (args[0] === 'rev-parse' ? SHA : ''),
      env: {},
      execArgv: [],
      nodeVersion: 'v99.0.0',
      newId: () => id,
      now: () => FIXED_NOW,
      ...overrides,
    },
  });
}

export function incompleteEnvironment(): EnvironmentManifest {
  return collectEnvironmentManifest({
    probes: {
      cpus: () => [],
      totalmem: () => 0,
      freeSpaceBytes: () => {
        throw new Error('unavailable');
      },
      run: () => {
        throw new Error('no git');
      },
      env: {},
      newId: () => 'env-incomplete',
      now: () => FIXED_NOW,
    },
  });
}

export function smallDataset() {
  return prepareDataset({ family: 'DS-P', seed: 7, options: { recordCount: 40 } });
}

/** A genuine benchmark result produced by the real runner. */
export async function sampleBenchmark(
  name = 'sample-operation',
  options: { iterations?: number; concurrency?: number; fail?: boolean } = {},
): Promise<BenchmarkResult> {
  let call = 0;

  return runBenchmark(
    () => {
      call += 1;

      if (options.fail && call % 3 === 0) {
        throw new Error('sample failure');
      }
    },
    {
      name,
      warmupIterations: 1,
      iterations: options.iterations ?? 6,
      concurrency: options.concurrency ?? 1,
    },
  );
}

export async function samplePocResult(
  environment: EnvironmentManifest,
  datasetId: string,
  seed: number,
  overrides: { rawUri?: string; fail?: boolean } = {},
): Promise<POCResult> {
  return createPOCResult({
    poc_id: 'POC-01',
    scenario: 'sample-scenario',
    candidate: 'sample-candidate',
    dataset_id: datasetId,
    seed,
    environment_manifest_id: environment.id,
    runs: [await sampleBenchmark('sample-run', overrides.fail ? { fail: true } : {})],
    raw_uri: overrides.rawUri ?? 'raw.json',
    operation_mix: { read: 0.8, write: 0.2 },
  });
}

export async function sampleReport(
  options: {
    environment?: EnvironmentManifest;
    withPoc?: boolean;
    purpose?: BenchmarkReport['purpose'];
  } = {},
): Promise<BenchmarkReport> {
  const environment = options.environment ?? completeEnvironment();
  const dataset = smallDataset();
  const benchmark = await sampleBenchmark();
  const pocResults = options.withPoc
    ? [
        await samplePocResult(
          environment,
          dataset.manifest.metadata.id,
          dataset.manifest.metadata.seed,
        ),
      ]
    : [];

  return createBenchmarkReport({
    id: 'report-test-1',
    environment,
    dataset: dataset.manifest,
    benchmarks: pocResults[0] ? pocResults[0].runs : [benchmark],
    pocResults,
    ...(options.purpose ? { purpose: options.purpose } : {}),
    now: () => FIXED_NOW,
  });
}
