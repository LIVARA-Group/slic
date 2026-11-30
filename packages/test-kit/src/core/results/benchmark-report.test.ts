import { describe, expect, it } from 'vitest';
import {
  completeEnvironment,
  FIXED_NOW,
  incompleteEnvironment,
  sampleBenchmark,
  samplePocResult,
  sampleReport,
  smallDataset,
} from '../../testing/fixtures.js';
import { assessEnvironmentManifest } from '../environment/environment-manifest.js';
import { assessReportValidity, createBenchmarkReport } from './benchmark-report.js';
import { validateBenchmarkReport } from './report-validation.js';

describe('createBenchmarkReport', () => {
  it('creates a report carrying the manifests, results and a reproducibility block', async () => {
    const environment = completeEnvironment();
    const dataset = smallDataset();
    const benchmark = await sampleBenchmark();
    const report = createBenchmarkReport({
      id: 'r1',
      environment,
      dataset: dataset.manifest,
      benchmarks: [benchmark],
      now: () => FIXED_NOW,
    });

    expect(report).toMatchObject({
      schemaVersion: 2,
      id: 'r1',
      createdAt: FIXED_NOW.toISOString(),
      purpose: 'technical-validation',
      pocResults: [],
    });
    expect(report.environment).toBe(environment);
    expect(report.dataset).toBe(dataset.manifest);
    expect(report.benchmarks).toEqual([benchmark]);
    expect(report.reproducibility).toEqual({
      datasetId: dataset.manifest.metadata.id,
      datasetFamily: 'DS-P',
      generatorVersion: dataset.manifest.metadata.generatorVersion,
      seed: 7,
      datasetChecksum: dataset.manifest.metadata.checksum,
      commitSha: 'a'.repeat(40),
    });
    expect(report.environmentAssessment).toEqual(assessEnvironmentManifest(environment));
    expect(validateBenchmarkReport(report)).toEqual([]);
  });

  it('is reproducible: same inputs and clock give a byte-identical report', async () => {
    const a = await sampleReport({ withPoc: true });
    const b = createBenchmarkReport({
      id: a.id,
      environment: a.environment,
      dataset: a.dataset,
      benchmarks: a.benchmarks,
      pocResults: a.pocResults,
      now: () => FIXED_NOW,
    });

    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  describe('POC cross-references', () => {
    it('accepts POC results matching the report dataset and environment', async () => {
      const report = await sampleReport({ withPoc: true });

      expect(report.pocResults).toHaveLength(1);
      expect(validateBenchmarkReport(report)).toEqual([]);
    });

    it.each([
      [
        'dataset ID',
        (r: Awaited<ReturnType<typeof samplePocResult>>) => ({ ...r, dataset_id: 'other' }),
        /dataset ID does not match/,
      ],
      [
        'seed',
        (r: Awaited<ReturnType<typeof samplePocResult>>) => ({ ...r, seed: 999 }),
        /seed does not match/,
      ],
      [
        'environment manifest ID',
        (r: Awaited<ReturnType<typeof samplePocResult>>) => ({
          ...r,
          environment_manifest_id: 'other',
        }),
        /environment manifest ID does not match/,
      ],
    ])('rejects a POC result with a different %s', async (_name, mutate, pattern) => {
      const environment = completeEnvironment();
      const dataset = smallDataset();
      const poc = await samplePocResult(
        environment,
        dataset.manifest.metadata.id,
        dataset.manifest.metadata.seed,
      );

      expect(() =>
        createBenchmarkReport({
          id: 'x',
          environment,
          dataset: dataset.manifest,
          benchmarks: [],
          pocResults: [mutate(poc)],
        }),
      ).toThrow(pattern);
    });
  });
});

describe('report validity (is this a technical result?)', () => {
  it('is usable when it is a technical-validation report with a complete environment and complete runs', async () => {
    const report = await sampleReport();

    expect(report.validity).toEqual({ usableAsTechnicalResult: true, reasons: [] });
  });

  it('is not usable when the environment manifest is incomplete, and says exactly what is missing', async () => {
    const report = await sampleReport({ environment: incompleteEnvironment() });

    expect(report.validity.usableAsTechnicalResult).toBe(false);
    expect(report.validity.reasons.join()).toMatch(
      /environment manifest incomplete: missing host\.cpu\.model/,
    );
    expect(report.environmentAssessment.complete).toBe(false);
  });

  it('is never usable as a technical result when it is a harness self-test', async () => {
    const report = await sampleReport({ purpose: 'harness-selftest' });

    expect(report.validity.usableAsTechnicalResult).toBe(false);
    expect(report.validity.reasons[0]).toMatch(/self-test/);
  });

  it('flags aborted runs, runs without a successful operation and unavailable memory measurements', async () => {
    const good = await sampleBenchmark();
    const environment = incompleteEnvironment();
    const validity = assessReportValidity('technical-validation', { complete: true, missing: [] }, [
      { ...good, name: 'a', aborted: true },
      { ...good, name: 'b', duration: null },
      {
        ...good,
        name: 'c',
        memoryMeasurement: { ...good.memoryMeasurement, runtime: 'unavailable' },
      },
    ]);

    expect(environment.id).toBe('env-incomplete');
    expect(validity.reasons).toEqual([
      'a: aborted before completing its iterations',
      'b: no successful measured operation',
      'c: memory measurement unavailable',
    ]);
    expect(
      assessReportValidity('technical-validation', { complete: true, missing: [] }, []).reasons,
    ).toEqual(['no benchmark results']);
  });

  it('still reports a run that has failed operations (failures are results, not invalidations)', async () => {
    const report = await sampleReport({ withPoc: true });
    const failing = await samplePocResult(
      report.environment,
      report.dataset.metadata.id,
      report.dataset.metadata.seed,
      { fail: true },
    );

    expect(failing.failures.length).toBeGreaterThan(0);
    expect(failing.runs[0]?.operations.failed).toBeGreaterThan(0);
  });
});

describe('validateBenchmarkReport (untrusted input)', () => {
  it('rejects non-objects and wrong schema versions', async () => {
    const report = await sampleReport();

    expect(validateBenchmarkReport(null)).toEqual(['report must be an object']);
    expect(validateBenchmarkReport({ ...report, schemaVersion: 1 }).join()).toMatch(
      /schemaVersion/,
    );
    expect(validateBenchmarkReport({ ...report, purpose: 'x' }).join()).toMatch(/purpose/);
  });

  it('rejects an invalid environment or dataset manifest before looking at anything else', async () => {
    const report = await sampleReport();

    expect(validateBenchmarkReport({ ...report, environment: {} }).join()).toMatch(/environment/);
    expect(validateBenchmarkReport({ ...report, dataset: { schemaVersion: 1 } }).join()).toMatch(
      /dataset/,
    );
  });

  it('detects a reproducibility block that disagrees with the manifests', async () => {
    const report = await sampleReport();

    for (const field of [
      'seed',
      'datasetChecksum',
      'datasetId',
      'generatorVersion',
      'commitSha',
    ] as const) {
      const forged = {
        ...report,
        reproducibility: { ...report.reproducibility, [field]: field === 'seed' ? 1 : 'x' },
      };

      expect(validateBenchmarkReport(forged).join()).toMatch(/reproducibility does not match/);
    }
  });

  it('detects a tampered environment assessment or validity', async () => {
    const report = await sampleReport({ environment: incompleteEnvironment() });

    expect(
      validateBenchmarkReport({
        ...report,
        environmentAssessment: { complete: true, missing: [] },
      }).join(),
    ).toMatch(/environmentAssessment/);
    expect(
      validateBenchmarkReport({
        ...report,
        validity: { usableAsTechnicalResult: true, reasons: [] },
      }).join(),
    ).toMatch(/validity does not match/);
  });

  it('detects benchmark statistics that no longer match the raw samples', async () => {
    const report = await sampleReport();
    const [benchmark] = report.benchmarks;
    const doctored = { ...benchmark, samplesMs: benchmark?.samplesMs.map((value) => value + 1) };

    expect(validateBenchmarkReport({ ...report, benchmarks: [doctored] }).join()).toMatch(
      /does not match the raw samples/,
    );
  });

  it('detects POC percentiles that were edited after the fact', async () => {
    const report = await sampleReport({ withPoc: true });
    const [poc] = report.pocResults;
    const doctored = { ...poc, percentiles: { p50: 0.000001, p95: 0.000001, p99: 0.000001 } };

    expect(validateBenchmarkReport({ ...report, pocResults: [doctored] }).join()).toMatch(
      /percentiles\.p50 does not match/,
    );
  });

  it('detects POC failures that were dropped from the summary', async () => {
    const environment = completeEnvironment();
    const dataset = smallDataset();
    const poc = await samplePocResult(
      environment,
      dataset.manifest.metadata.id,
      dataset.manifest.metadata.seed,
      { fail: true },
    );
    const report = createBenchmarkReport({
      id: 'x',
      environment,
      dataset: dataset.manifest,
      benchmarks: poc.runs,
      pocResults: [poc],
      now: () => FIXED_NOW,
    });

    expect(validateBenchmarkReport(report)).toEqual([]);
    expect(
      validateBenchmarkReport({ ...report, pocResults: [{ ...poc, failures: [] }] }).join(),
    ).toMatch(/failures must include every failure/);
  });

  it('detects inconsistent operation counts and sample counts', async () => {
    const report = await sampleReport();
    const [benchmark] = report.benchmarks;
    const bad = { ...benchmark, operations: { attempted: 99, succeeded: 99, failed: 0 } };

    expect(validateBenchmarkReport({ ...report, benchmarks: [bad] }).join()).toMatch(
      /samplesMs length must equal|attempted must equal/,
    );
  });
});

describe('reports with an all-failed run', () => {
  it('are valid and validate with null percentiles, but are not usable as technical results', async () => {
    const { runBenchmark } = await import('../../infrastructure/benchmark/benchmark-runner.js');
    const { createPOCResult } = await import('./poc-result.js');
    const environment = completeEnvironment();
    const dataset = smallDataset();
    const run = await runBenchmark(
      () => {
        throw new Error('unsupported');
      },
      { name: 'doomed', warmupIterations: 0, iterations: 3 },
    );
    const poc = createPOCResult({
      poc_id: 'POC-01',
      scenario: 's',
      candidate: 'c',
      dataset_id: dataset.manifest.metadata.id,
      seed: 7,
      environment_manifest_id: environment.id,
      runs: [run],
      raw_uri: 'raw.json',
      operation_mix: { x: 1 },
    });
    const report = createBenchmarkReport({
      id: 'x',
      environment,
      dataset: dataset.manifest,
      benchmarks: [run],
      pocResults: [poc],
      now: () => FIXED_NOW,
    });

    expect(poc.percentiles).toBeNull();
    expect(validateBenchmarkReport(report)).toEqual([]);
    expect(report.validity.usableAsTechnicalResult).toBe(false);
    expect(
      validateBenchmarkReport({
        ...report,
        pocResults: [{ ...poc, percentiles: { p50: 1, p95: 1, p99: 1 } }],
      }).join(),
    ).toMatch(/percentiles must be null/);
  });
});
