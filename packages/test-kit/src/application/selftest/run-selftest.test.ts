import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { completeEnvironment, incompleteEnvironment } from '../../testing/fixtures.js';
import { verifyBenchmarkArtifacts } from '../reporting/verify-artifacts.js';
import { runSelfTest, selfTestDatasetRequests } from './run-selftest.js';

describe('runSelfTest', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-selftest-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('covers all six dataset families', () => {
    expect(
      selfTestDatasetRequests(1)
        .map((request) => request.family)
        .sort(),
    ).toEqual(['DS-A', 'DS-C', 'DS-G', 'DS-I', 'DS-P', 'DS-T']);
  });

  it('passes every check, writes verifiable artifacts and never claims a technical result', async () => {
    const result = await runSelfTest({
      outputDirectory: join(directory, 'out'),
      seed: 20261115,
      collectEnvironment: () => completeEnvironment(),
    });

    expect(result.checks.every((check) => check.passed)).toBe(true);
    expect(result.checks.map((check) => check.name)).toEqual([
      expect.stringMatching(/^dataset families/),
      expect.stringMatching(/^ACK ledger/),
      expect.stringMatching(/^benchmark -> raw results/),
      expect.stringMatching(/^the artifact verifier/),
    ]);
    expect(result.passed).toBe(true);
    expect(result.environmentComplete).toBe(true);

    const report = JSON.parse(await readFile(result.artifacts.report, 'utf8'));

    expect(report).toMatchObject({
      purpose: 'harness-selftest',
      validity: { usableAsTechnicalResult: false },
    });
    expect(report.pocResults[0]).toMatchObject({
      poc_id: 'SELFTEST',
      candidate: 'trivial-in-memory-engine',
    });
    expect((await verifyBenchmarkArtifacts(result.artifacts.report)).verified).toBe(true);
    expect((await readdir(join(directory, 'out'))).sort()).toEqual([
      'selftest-raw.json',
      'selftest-report.json',
    ]);
  }, 60_000);

  it('runs on an incomplete environment but says so', async () => {
    const result = await runSelfTest({
      outputDirectory: directory,
      seed: 1,
      collectEnvironment: () => incompleteEnvironment(),
    });

    expect(result.passed).toBe(true);
    expect(result.environmentComplete).toBe(false);
  }, 60_000);

  it('does not overwrite earlier self-test artifacts: a rerun into the same directory fails a check', async () => {
    const first = await runSelfTest({
      outputDirectory: directory,
      seed: 1,
      collectEnvironment: () => completeEnvironment(),
    });
    const before = await readFile(first.artifacts.report, 'utf8');
    const second = await runSelfTest({
      outputDirectory: directory,
      seed: 1,
      collectEnvironment: () => completeEnvironment(),
    });

    expect(second.passed).toBe(false);
    expect(second.checks.find((check) => !check.passed)?.detail).toMatch(/Refusing to overwrite/);
    expect(await readFile(first.artifacts.report, 'utf8')).toBe(before);
  }, 60_000);

  it('is deterministic about the datasets it checks: the same seed verifies the same checksums', async () => {
    const a = await runSelfTest({
      outputDirectory: join(directory, 'a'),
      seed: 9,
      collectEnvironment: () => completeEnvironment(),
    });
    const b = await runSelfTest({
      outputDirectory: join(directory, 'b'),
      seed: 9,
      collectEnvironment: () => completeEnvironment(),
    });

    expect(
      JSON.parse(await readFile(a.artifacts.report, 'utf8')).reproducibility.datasetChecksum,
    ).toBe(JSON.parse(await readFile(b.artifacts.report, 'utf8')).reproducibility.datasetChecksum);
  }, 60_000);
});
