import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { completeEnvironment, smallDataset } from '../../testing/fixtures.js';
import { defaultPocWorkflowDependencies, runPocWorkflow } from '../poc/run-poc-workflow.js';
import { verifyBenchmarkArtifacts } from './verify-artifacts.js';

/** Parsed JSON is deliberately untyped: these tests tamper with arbitrary fields. */
type ParsedJson = ReturnType<typeof JSON.parse>;

describe('verifyBenchmarkArtifacts', () => {
  let directory: string;
  let reportPath: string;
  let rawPath: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-verify-'));
    reportPath = join(directory, 'report.json');
    rawPath = join(directory, 'raw', 'raw.json');

    await runPocWorkflow(
      {
        reportId: 'verify-1',
        pocId: 'POC-01',
        scenario: 'baseline',
        candidate: 'sample',
        dataset: smallDataset(),
        operationMix: { read: 0.5, write: 0.5 },
        runs: [
          {
            benchmark: { name: 'op', warmupIterations: 1, iterations: 10 },
            operation: () => undefined,
          },
        ],
        rawOutputPath: rawPath,
        reportOutputPath: reportPath,
      },
      { ...defaultPocWorkflowDependencies, collectEnvironment: () => completeEnvironment() },
    );
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  async function edit(path: string, change: (value: ParsedJson) => void): Promise<void> {
    const value = JSON.parse(await readFile(path, 'utf8'));

    change(value);
    await writeFile(path, JSON.stringify(value));
  }

  it('verifies untouched artifacts, including raw files and dataset regeneration', async () => {
    expect(await verifyBenchmarkArtifacts(reportPath)).toEqual({
      verified: true,
      reportId: 'verify-1',
      usableAsTechnicalResult: true,
      rawFilesChecked: [rawPath],
      datasetRegenerated: true,
      issues: [],
    });
  });

  it('can skip the (possibly expensive) dataset regeneration', async () => {
    const result = await verifyBenchmarkArtifacts(reportPath, { regenerateDataset: false });

    expect(result).toMatchObject({ verified: true, datasetRegenerated: false });
  });

  it('detects raw samples edited after the fact', async () => {
    await edit(rawPath, (raw) => {
      raw.runs[0].samplesMs = raw.runs[0].samplesMs.map((sample: number) => sample + 1);
    });

    const result = await verifyBenchmarkArtifacts(reportPath);

    expect(result.verified).toBe(false);
    expect(result.issues.join('\n')).toMatch(
      /raw file|runs differs|does not match the raw samples/,
    );
  });

  it('detects raw results that belong to another run (swapped scenario or candidate)', async () => {
    await edit(rawPath, (raw) => {
      raw.candidate = 'someone-else';
    });
    expect((await verifyBenchmarkArtifacts(reportPath)).issues.join()).toMatch(
      /raw file candidate differs/,
    );
  });

  it('detects a missing raw file', async () => {
    await rm(rawPath);

    const result = await verifyBenchmarkArtifacts(reportPath);

    expect(result.verified).toBe(false);
    expect(result.issues.join()).toMatch(/raw results unavailable at raw\/raw\.json/);
  });

  it('detects a summary edited to look better than the samples', async () => {
    await edit(reportPath, (report) => {
      report.pocResults[0].percentiles = { p50: 0.000001, p95: 0.000001, p99: 0.000001 };
    });
    expect((await verifyBenchmarkArtifacts(reportPath)).issues.join()).toMatch(
      /percentiles\.p50 does not match/,
    );
  });

  it('detects a dataset manifest whose parameters no longer regenerate its checksum', async () => {
    await edit(reportPath, (report) => {
      report.dataset.parameters.recordCount = 60;
    });
    await edit(rawPath, (raw) => {
      raw.dataset.parameters.recordCount = 60;
    });

    const result = await verifyBenchmarkArtifacts(reportPath);

    expect(result.verified).toBe(false);
    expect(result.issues.join()).toMatch(/dataset: checksum mismatch/);
  });

  it('reports instead of throwing for unreadable or non-JSON reports', async () => {
    expect((await verifyBenchmarkArtifacts(join(directory, 'nope.json'))).issues[0]).toMatch(
      /cannot read report/,
    );
    await writeFile(reportPath, '{broken');
    expect((await verifyBenchmarkArtifacts(reportPath)).issues[0]).toMatch(/Not valid JSON/);
  });

  it('resolves absolute raw paths as well as relative ones', async () => {
    await edit(reportPath, (report) => {
      report.pocResults[0].raw_uri = rawPath;
    });
    expect(
      (await verifyBenchmarkArtifacts(reportPath, { regenerateDataset: false })).verified,
    ).toBe(true);
  });
});
