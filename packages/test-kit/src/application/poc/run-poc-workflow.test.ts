import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtifactExistsError } from '../../infrastructure/reporting/json-file.js';
import { readBenchmarkReport } from '../../infrastructure/reporting/report-writer.js';
import { completeEnvironment, sampleBenchmark, smallDataset } from '../../testing/fixtures.js';
import { verifyBenchmarkArtifacts } from '../reporting/verify-artifacts.js';
import {
  defaultPocWorkflowDependencies,
  type PocWorkflowDependencies,
  rawUriFor,
  runPocWorkflow,
} from './run-poc-workflow.js';

describe('rawUriFor', () => {
  it('is relative to the report directory and uses forward slashes', () => {
    expect(rawUriFor(join('out', 'report.json'), join('out', 'raw', 'raw.json'))).toBe(
      'raw/raw.json',
    );
    expect(rawUriFor(join('out', 'a', 'report.json'), join('out', 'raw.json'))).toBe('../raw.json');
    expect(rawUriFor('report.json', 'raw.json')).toBe('raw.json');
  });
});

describe('runPocWorkflow', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-poc-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  function request(overrides: Record<string, unknown> = {}) {
    return {
      reportId: 'poc-report-1',
      pocId: 'POC-01',
      scenario: 'baseline',
      candidate: 'sample-engine',
      dataset: smallDataset(),
      operationMix: { read: 0.75, write: 0.25 },
      runs: [
        {
          benchmark: { name: 'op', warmupIterations: 1, iterations: 8 },
          operation: () => undefined,
        },
      ],
      rawOutputPath: join(directory, 'raw', 'raw.json'),
      reportOutputPath: join(directory, 'report.json'),
      ...overrides,
    };
  }

  const deps = (overrides: Partial<PocWorkflowDependencies> = {}): PocWorkflowDependencies => ({
    ...defaultPocWorkflowDependencies,
    collectEnvironment: () => completeEnvironment(),
    ...overrides,
  });

  it('writes raw measurements and a report that verify end to end, and are usable as a technical result', async () => {
    const report = await runPocWorkflow(request(), deps());
    const verification = await verifyBenchmarkArtifacts(join(directory, 'report.json'));

    expect(report.pocResults[0]).toMatchObject({
      poc_id: 'POC-01',
      candidate: 'sample-engine',
      raw_uri: 'raw/raw.json',
    });
    expect(report.validity.usableAsTechnicalResult).toBe(true);
    expect(verification).toMatchObject({
      verified: true,
      rawFilesChecked: [join(directory, 'raw', 'raw.json')],
      datasetRegenerated: true,
    });
    expect(await readBenchmarkReport(join(directory, 'report.json'))).toEqual(report);
  });

  it('keeps raw results independent of the summary: they exist even if the report cannot be written', async () => {
    const writeReport = vi
      .fn<PocWorkflowDependencies['writeReport']>()
      .mockRejectedValue(new Error('report disk error'));

    await expect(runPocWorkflow(request(), deps({ writeReport }))).rejects.toThrow(
      'report disk error',
    );
    expect(
      JSON.parse(await readFile(join(directory, 'raw', 'raw.json'), 'utf8')).runs,
    ).toHaveLength(1);
  });

  it('refuses before running anything when an output already exists', async () => {
    const runBenchmark = vi.fn<PocWorkflowDependencies['runBenchmark']>(
      defaultPocWorkflowDependencies.runBenchmark,
    );

    await writeFile(join(directory, 'report.json'), 'earlier evidence');
    await expect(runPocWorkflow(request(), deps({ runBenchmark }))).rejects.toBeInstanceOf(
      ArtifactExistsError,
    );
    expect(runBenchmark).not.toHaveBeenCalled();
    expect(await readFile(join(directory, 'report.json'), 'utf8')).toBe('earlier evidence');
  });

  it('runs a second time into fresh paths without touching the first artifacts', async () => {
    await runPocWorkflow(request(), deps());

    const first = await readFile(join(directory, 'report.json'), 'utf8');

    await runPocWorkflow(
      request({
        rawOutputPath: join(directory, 'raw2.json'),
        reportOutputPath: join(directory, 'report2.json'),
      }),
      deps(),
    );
    expect(await readFile(join(directory, 'report.json'), 'utf8')).toBe(first);
  });

  it('records operation failures in both the run and the POC summary instead of throwing', async () => {
    let calls = 0;
    const report = await runPocWorkflow(
      request({
        runs: [
          {
            benchmark: { name: 'flaky', warmupIterations: 0, iterations: 6 },
            operation: () => {
              calls += 1;
              if (calls % 2 === 0) throw new Error('write conflict');
            },
          },
        ],
      }),
      deps(),
    );

    expect(report.pocResults[0]?.failures).toHaveLength(3);
    expect(report.pocResults[0]?.failures[0]?.message).toBe('write conflict');
    expect(report.benchmarks[0]?.operations).toEqual({ attempted: 6, succeeded: 3, failed: 3 });
    expect((await verifyBenchmarkArtifacts(join(directory, 'report.json'))).verified).toBe(true);
  });

  it('marks the report unusable when the environment is incomplete', async () => {
    const report = await runPocWorkflow(
      request(),
      deps({ collectEnvironment: () => completeEnvironment({ cpus: () => [] }) }),
    );

    expect(report.validity.usableAsTechnicalResult).toBe(false);
    expect(report.validity.reasons.join()).toMatch(/host\.cpu\.model/);
  });

  it('labels harness self-tests so they cannot pass as technical results', async () => {
    const report = await runPocWorkflow(request({ purpose: 'harness-selftest' }), deps());

    expect(report.purpose).toBe('harness-selftest');
    expect(report.validity.usableAsTechnicalResult).toBe(false);
  });

  it('requires at least one run and propagates benchmark errors', async () => {
    await expect(runPocWorkflow(request({ runs: [] }), deps())).rejects.toThrow(
      'at least one benchmark run',
    );
    await expect(
      runPocWorkflow(
        request(),
        deps({
          runBenchmark: async () => {
            throw new Error('invalid options');
          },
        }),
      ),
    ).rejects.toThrow('invalid options');
  });

  it('refuses a cold run that cannot actually go cold', async () => {
    await expect(
      runPocWorkflow(
        request({
          runs: [
            {
              benchmark: { name: 'cold', cacheState: 'cold', warmupIterations: 0 },
              operation: () => undefined,
            },
          ],
        }),
        deps(),
      ),
    ).rejects.toThrow(/resetCache/);
  });

  it('runs benchmarks in the given order and passes the real dataset identity through', async () => {
    const order: string[] = [];
    const run = (name: string) => ({
      benchmark: { name, warmupIterations: 0, iterations: 1 },
      operation: () => void order.push(name),
    });
    const dataset = smallDataset();
    const report = await runPocWorkflow(
      request({ dataset, runs: [run('first'), run('second')] }),
      deps(),
    );

    expect(order).toEqual(['first', 'second']);
    expect(report.benchmarks.map((b) => b.name)).toEqual(['first', 'second']);
    expect(report.pocResults[0]).toMatchObject({
      dataset_id: dataset.manifest.metadata.id,
      seed: dataset.manifest.metadata.seed,
    });
    expect((await sampleBenchmark()).name).toBe('sample-operation');
  });
});
