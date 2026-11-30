import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ArtifactExistsError,
  assertArtifactPathsFree,
  readJsonFile,
  writeJsonFile,
} from './json-file.js';

describe('json artifact files', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-json-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes pretty JSON with a trailing newline, creating parent directories, leaving no temporary files', async () => {
    const path = join(directory, 'a', 'b', 'out.json');

    await writeJsonFile(path, { b: 1, a: [1, 2] });

    expect(await readFile(path, 'utf8')).toBe('{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}\n');
    expect(await readdir(join(directory, 'a', 'b'))).toEqual(['out.json']);
  });

  it('never overwrites an existing artifact and leaves it byte-identical', async () => {
    const path = join(directory, 'out.json');

    await writeFile(path, 'precious evidence');
    await expect(writeJsonFile(path, { replaced: true })).rejects.toBeInstanceOf(
      ArtifactExistsError,
    );
    expect(await readFile(path, 'utf8')).toBe('precious evidence');
    expect(await readdir(directory)).toEqual(['out.json']);
  });

  it('overwrites only when explicitly asked', async () => {
    const path = join(directory, 'out.json');

    await writeFile(path, 'old');
    await writeJsonFile(path, { replaced: true }, { overwrite: true });
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ replaced: true });
    expect(await readdir(directory)).toEqual(['out.json']);
  });

  it('lets exactly one of many concurrent writers create the file', async () => {
    const path = join(directory, 'race.json');
    const outcomes = await Promise.allSettled(
      Array.from({ length: 12 }, (_, i) => writeJsonFile(path, { writer: i })),
    );

    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(
      outcomes.filter((o) => o.status === 'rejected' && o.reason instanceof ArtifactExistsError),
    ).toHaveLength(11);
    expect(await readdir(directory)).toEqual(['race.json']);
    expect(JSON.parse(await readFile(path, 'utf8'))).toHaveProperty('writer');
  });

  it('cleans up its temporary file when serialisation fails', async () => {
    const cyclic: Record<string, unknown> = {};

    cyclic.self = cyclic;
    await expect(writeJsonFile(join(directory, 'x.json'), cyclic)).rejects.toThrow(/circular/i);
    expect(await readdir(directory)).toEqual([]);
  });

  it('reads JSON and reports unreadable or non-JSON files clearly', async () => {
    const path = join(directory, 'in.json');

    await writeFile(path, '{"a":1}');
    expect(await readJsonFile(path)).toEqual({ a: 1 });
    await writeFile(path, '{broken');
    await expect(readJsonFile(path)).rejects.toThrow(/Not valid JSON/);
    await expect(readJsonFile(join(directory, 'missing.json'))).rejects.toThrow(/ENOENT/);
  });

  it('asserts planned output paths are free before any work is done', async () => {
    const taken = join(directory, 'taken.json');

    await writeFile(taken, 'x');
    await expect(assertArtifactPathsFree([join(directory, 'free.json')])).resolves.toBeUndefined();
    await expect(
      assertArtifactPathsFree([join(directory, 'free.json'), taken]),
    ).rejects.toBeInstanceOf(ArtifactExistsError);
  });
});
