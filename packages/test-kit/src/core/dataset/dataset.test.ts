import { describe, expect, it } from 'vitest';
import {
  calculateDatasetChecksum,
  createDatasetManifest,
  isDatasetFamily,
  validateDatasetManifest,
} from './dataset.js';

describe('calculateDatasetChecksum', () => {
  const input = {
    family: 'DS-P' as const,
    seed: 42,
    generatorVersion: '1.0.0',
    data: {
      notes: [{ id: 'note_001', content: 'Test' }],
    },
  };

  it('generates a SHA-256 checksum', () => {
    expect(calculateDatasetChecksum(input)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('generates deterministic checksums', () => {
    expect(calculateDatasetChecksum(input)).toBe(calculateDatasetChecksum(input));
  });

  it('does not depend on object key order', () => {
    expect(
      calculateDatasetChecksum({
        ...input,
        data: { notes: [{ content: 'Test', id: 'note_001' }] },
      }),
    ).toBe(calculateDatasetChecksum(input));
  });

  it('changes when dataset content changes', () => {
    expect(
      calculateDatasetChecksum({
        ...input,
        data: { notes: [{ id: 'note_001', content: 'Changed' }] },
      }),
    ).not.toBe(calculateDatasetChecksum(input));
  });

  it('changes when generator version changes', () => {
    expect(
      calculateDatasetChecksum({
        ...input,
        generatorVersion: '2.0.0',
      }),
    ).not.toBe(calculateDatasetChecksum(input));
  });

  it('changes when dataset family changes', () => {
    expect(
      calculateDatasetChecksum({
        ...input,
        family: 'DS-G',
      }),
    ).not.toBe(calculateDatasetChecksum(input));
  });

  it('refuses data that cannot be serialised unambiguously', () => {
    expect(() => calculateDatasetChecksum({ ...input, data: { when: new Date(0) } })).toThrow(
      TypeError,
    );
  });
});

describe('createDatasetManifest', () => {
  const base = {
    family: 'DS-P' as const,
    seed: 7,
    generatorVersion: '1.0.0',
    data: { a: 1 },
    recordCounts: { notes: 1 },
  };

  it('produces an identical manifest for identical input', () => {
    expect(createDatasetManifest(base)).toEqual(createDatasetManifest(base));
  });

  it('derives the identifier from family, seed and checksum', () => {
    const manifest = createDatasetManifest(base);

    expect(manifest.metadata.id).toBe(`DS-P-7-${manifest.metadata.checksum.slice(0, 12)}`);
  });

  it('accepts a precomputed checksum from a streaming generator', () => {
    const checksum = 'a'.repeat(64);
    const manifest = createDatasetManifest({
      family: 'DS-G',
      seed: 1,
      generatorVersion: '1.0.0',
      checksum,
      recordCounts: { edges: 0 },
    });

    expect(manifest.metadata.checksum).toBe(checksum);
    expect(manifest.parameters).toEqual({});
    expect(manifest.limitations).toEqual([]);
  });
});

describe('validateDatasetManifest', () => {
  const valid = createDatasetManifest({
    family: 'DS-P',
    seed: 7,
    generatorVersion: '1.0.0',
    data: { a: 1 },
    recordCounts: { notes: 1 },
    distribution: { ratio: 0.5 },
    parameters: { size: 'S' },
    limitations: ['x'],
  });

  it('accepts a generated manifest', () => {
    expect(validateDatasetManifest(valid)).toEqual([]);
  });

  it.each([
    ['non-object', 'nope', /must be an object/],
    ['wrong schemaVersion', { ...valid, schemaVersion: 2 }, /schemaVersion/],
    [
      'unknown family',
      { ...valid, metadata: { ...valid.metadata, family: 'DS-Z' } },
      /documented family/,
    ],
    ['seed out of range', { ...valid, metadata: { ...valid.metadata, seed: -1 } }, /seed/],
    ['bad checksum', { ...valid, metadata: { ...valid.metadata, checksum: 'abc' } }, /checksum/],
    [
      'id not derived from checksum',
      { ...valid, metadata: { ...valid.metadata, id: 'DS-P-7-000000000000' } },
      /does not match/,
    ],
    ['negative count', { ...valid, recordCounts: { notes: -1 } }, /recordCounts\.notes/],
    ['fractional count', { ...valid, recordCounts: { notes: 1.5 } }, /recordCounts\.notes/],
    ['non-finite distribution', { ...valid, distribution: { a: Number.NaN } }, /distribution\.a/],
    ['non-JSON parameters', { ...valid, parameters: { a: undefined } }, /JSON-compatible/],
    ['non-string limitation', { ...valid, limitations: [1] }, /limitations/],
  ])('rejects %s', (_name, manifest, pattern) => {
    expect(validateDatasetManifest(manifest).join('\n')).toMatch(pattern);
  });

  it('knows the six documented families', () => {
    for (const family of ['DS-P', 'DS-G', 'DS-T', 'DS-A', 'DS-C', 'DS-I']) {
      expect(isDatasetFamily(family)).toBe(true);
    }

    expect(isDatasetFamily('DS-X')).toBe(false);
  });
});
