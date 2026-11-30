import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleReport } from '../../testing/fixtures.js';
import { ArtifactExistsError } from './json-file.js';
import { readBenchmarkReport, writeBenchmarkReport } from './report-writer.js';

describe('benchmark report persistence', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-report-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes a report that reads back identically, including complete POC results', async () => {
    const report = await sampleReport({ withPoc: true });
    const path = join(directory, 'nested', 'report.json');

    await writeBenchmarkReport(report, path);

    expect(await readBenchmarkReport(path)).toEqual(report);
    expect(JSON.parse(await readFile(path, 'utf8')).pocResults[0].runs[0].samplesMs).toEqual(
      report.pocResults[0]?.runs[0]?.samplesMs,
    );
  });

  it('does not silently overwrite an existing report', async () => {
    const path = join(directory, 'report.json');

    await writeBenchmarkReport(await sampleReport(), path);

    const before = await readFile(path, 'utf8');

    await expect(
      writeBenchmarkReport(await sampleReport({ withPoc: true }), path),
    ).rejects.toBeInstanceOf(ArtifactExistsError);
    expect(await readFile(path, 'utf8')).toBe(before);
    await expect(
      writeBenchmarkReport(await sampleReport({ withPoc: true }), path, { overwrite: true }),
    ).resolves.toBeUndefined();
  });

  it('refuses to write an inconsistent report and writes nothing', async () => {
    const report = await sampleReport();
    const path = join(directory, 'bad.json');

    await expect(
      writeBenchmarkReport(
        { ...report, reproducibility: { ...report.reproducibility, seed: 12345 } },
        path,
      ),
    ).rejects.toThrow(/inconsistent report[\s\S]*reproducibility/);
    await expect(readFile(path)).rejects.toThrow(/ENOENT/);
  });

  it('refuses to read a report that was edited into inconsistency, naming the problem', async () => {
    const report = await sampleReport();
    const path = join(directory, 'report.json');

    await writeFile(
      path,
      JSON.stringify({
        ...report,
        validity: { usableAsTechnicalResult: true, reasons: [] },
        environmentAssessment: { complete: true, missing: [] },
        environment: {
          ...report.environment,
          host: { ...report.environment.host, cpu: { model: null, logicalCores: null } },
        },
      }),
    );
    await expect(readBenchmarkReport(path)).rejects.toThrow(/Invalid benchmark report/);
  });
});
