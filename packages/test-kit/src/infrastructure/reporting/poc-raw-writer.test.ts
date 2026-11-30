import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { completeEnvironment, sampleBenchmark, smallDataset } from '../../testing/fixtures.js';
import { ArtifactExistsError } from './json-file.js';
import {
  type POCRawResults,
  readPOCRawResults,
  validatePOCRawResults,
  writePOCRawResults,
} from './poc-raw-writer.js';

async function rawResults(): Promise<POCRawResults> {
  const dataset = smallDataset();

  return {
    schemaVersion: 2,
    poc_id: 'POC-01',
    scenario: 'baseline',
    candidate: 'sample',
    dataset: dataset.manifest,
    environment: completeEnvironment(),
    seed: dataset.manifest.metadata.seed,
    operation_mix: { read: 1 },
    runs: [await sampleBenchmark('insert-records')],
  };
}

describe('raw POC results', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-raw-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes raw results as JSON, creates parent directories and reads them back', async () => {
    const results = await rawResults();
    const path = join(directory, 'raw', 'poc-01.json');

    await writePOCRawResults(results, path);

    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(results);
    expect(await readPOCRawResults(path)).toEqual(results);
  });

  it('keeps every raw sample', async () => {
    const results = await rawResults();
    const path = join(directory, 'raw.json');

    await writePOCRawResults(results, path);

    expect((await readPOCRawResults(path)).runs[0]?.samplesMs).toEqual(results.runs[0]?.samplesMs);
  });

  it('does not overwrite an existing raw results file', async () => {
    const path = join(directory, 'raw.json');

    await writePOCRawResults(await rawResults(), path);

    const before = await readFile(path, 'utf8');

    await expect(writePOCRawResults(await rawResults(), path)).rejects.toBeInstanceOf(
      ArtifactExistsError,
    );
    expect(await readFile(path, 'utf8')).toBe(before);
  });

  it('rejects inconsistent raw results and writes nothing', async () => {
    const results = await rawResults();
    const path = join(directory, 'raw.json');

    await expect(writePOCRawResults({ ...results, seed: 1 }, path)).rejects.toThrow(
      /seed does not match/,
    );
    await expect(writePOCRawResults({ ...results, candidate: ' ' }, path)).rejects.toThrow(
      /candidate/,
    );
    await expect(writePOCRawResults({ ...results, runs: [] }, path)).rejects.toThrow(/runs/);
    await expect(readFile(path)).rejects.toThrow(/ENOENT/);
  });

  it('validates untrusted raw files', async () => {
    const results = await rawResults();
    const [run] = results.runs;

    expect(validatePOCRawResults(results)).toEqual([]);
    expect(validatePOCRawResults(null)).toEqual(['raw results must be an object']);
    expect(validatePOCRawResults({ ...results, schemaVersion: 1 }).join()).toMatch(/schemaVersion/);
    expect(
      validatePOCRawResults({ ...results, runs: [{ ...run, samplesMs: [-1] }] }).join(),
    ).toMatch(/samplesMs/);
  });
});
