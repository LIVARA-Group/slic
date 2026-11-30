import { describe, expect, it } from 'vitest';
import {
  DATASET_FAMILIES,
  type DatasetManifest,
  datasetIdFor,
} from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import { invalid } from '../../testing/invalid.js';
import { type DatasetRequest, prepareAnyDataset, prepareDataset } from './prepare-dataset.js';
import {
  CURRENT_GENERATOR_VERSIONS,
  requestFromManifest,
  verifyDataset,
} from './verify-dataset.js';

const SEED = 20261115;

/** One small request per family. */
const requests: DatasetRequest[] = [
  { family: 'DS-P', seed: SEED, options: { recordCount: 200 } },
  {
    family: 'DS-G',
    seed: SEED,
    options: {
      nodeCount: 300,
      degreeDistribution: 'hub',
      hubCount: 2,
      hubDegree: 60,
      edgeFactor: 6,
    },
  },
  { family: 'DS-T', seed: SEED, options: { documentCount: 300, queryCount: 21 } },
  {
    family: 'DS-A',
    seed: SEED,
    options: {
      groups: [{ sizeBytes: { min: 100, max: 900 }, count: 20, compressibility: 'mixed' }],
      duplicateCount: 3,
    },
  },
  {
    family: 'DS-C',
    seed: SEED,
    options: {
      objectSizes: [1024],
      objectsPerSize: 1,
      encryptionCount: 500,
      simulatedObjectCount: 20,
      deviceEventCount: 8,
    },
  },
  { family: 'DS-I', seed: SEED, options: { filesPerCategory: 2 } },
];

describe('prepareDataset', () => {
  it('covers every documented family', () => {
    expect(requests.map((request) => request.family).sort()).toEqual([...DATASET_FAMILIES].sort());
  });

  it.each(requests.map((request) => [request.family, request] as const))(
    '%s: prepares a manifest-bearing dataset deterministically',
    (family, request) => {
      const first = prepareAnyDataset(request);
      const second = prepareAnyDataset(request);

      expect(first.manifest.metadata.family).toBe(family);
      expect(first.manifest.metadata.seed).toBe(SEED);
      expect(first.manifest.metadata.generatorVersion).toBe(CURRENT_GENERATOR_VERSIONS[family]);
      expect(first.manifest).toEqual(second.manifest);
      expect(Object.keys(first.manifest.recordCounts).length).toBeGreaterThan(0);
      expect(first.manifest.limitations.length).toBeGreaterThan(0);
    },
  );

  it('produces different checksums for different seeds in every family', () => {
    for (const request of requests) {
      const a = prepareAnyDataset(request);
      const b = prepareAnyDataset({ ...request, seed: SEED + 1 });

      expect(b.manifest.metadata.checksum).not.toBe(a.manifest.metadata.checksum);
    }
  });

  it('rejects an unknown family and invalid options instead of defaulting', () => {
    expect(() => prepareDataset(invalid({ family: 'DS-X', seed: 1 }))).toThrow(
      /Unknown dataset family/,
    );
    expect(() => prepareDataset({ family: 'DS-P', seed: 1, options: {} })).toThrow(TypeError);
    expect(() => prepareDataset({ family: 'DS-P', seed: -1, options: { size: 'S' } })).toThrow(
      RangeError,
    );
  });

  it('allows families without required options to use defaults', () => {
    expect(prepareDataset({ family: 'DS-I', seed: 1 }).manifest.recordCounts.files).toBe(220);
  });
});

describe('verifyDataset (reproduction from a manifest)', () => {
  it.each(requests.map((request) => [request.family, request] as const))(
    '%s: a manifest regenerates to the same checksum',
    (_family, request) => {
      const { manifest } = prepareAnyDataset(request);
      const result = verifyDataset(manifest);

      expect(result).toMatchObject({
        verified: true,
        reasons: [],
        actualChecksum: manifest.metadata.checksum,
      });
      expect(requestFromManifest(manifest)).toMatchObject({ family: request.family, seed: SEED });
    },
  );

  it('survives a JSON round trip (as a manifest read from disk would)', () => {
    const { manifest } = prepareAnyDataset(defined(requests[0]));

    expect(verifyDataset(JSON.parse(JSON.stringify(manifest))).verified).toBe(true);
  });

  it('detects altered generation parameters', () => {
    const { manifest } = prepareAnyDataset(defined(requests[0]));
    const altered = { ...manifest, parameters: { ...manifest.parameters, recordCount: 300 } };
    const result = verifyDataset(altered);

    expect(result.verified).toBe(false);
    expect(result.reasons.join()).toMatch(/checksum mismatch/);
  });

  it('detects a recorded checksum that does not belong to the data', () => {
    const { manifest } = prepareAnyDataset(defined(requests[2]));
    const checksum = 'f'.repeat(64);
    const forged: DatasetManifest = {
      ...manifest,
      metadata: { ...manifest.metadata, checksum, id: datasetIdFor('DS-T', SEED, checksum) },
    };

    expect(verifyDataset(forged).reasons.join()).toMatch(/checksum mismatch/);
  });

  it('detects a manifest whose identifier was edited', () => {
    const { manifest } = prepareAnyDataset(defined(requests[0]));
    const result = verifyDataset({
      ...manifest,
      metadata: { ...manifest.metadata, id: 'DS-P-1-000000000000' },
    });

    expect(result.verified).toBe(false);
    expect(result.reasons.join()).toMatch(/does not match/);
  });

  it('says so when it cannot regenerate a manifest from another generator version', () => {
    const { manifest } = prepareAnyDataset(defined(requests[0]));
    const result = verifyDataset({
      ...manifest,
      metadata: { ...manifest.metadata, generatorVersion: '0.0.1' },
    });

    expect(result.verified).toBe(false);
    expect(result.reasons[0]).toMatch(/cannot regenerate/);
  });

  it('reports invalid manifests and failed regeneration without throwing', () => {
    expect(verifyDataset('nope').verified).toBe(false);
    expect(verifyDataset({}).reasons.length).toBeGreaterThan(0);

    const { manifest } = prepareAnyDataset(defined(requests[0]));
    const broken = verifyDataset({
      ...manifest,
      parameters: { ...manifest.parameters, recordCount: 5 },
    });

    expect(broken.verified).toBe(false);
    expect(broken.reasons.join()).toMatch(/regeneration failed/);
  });
});
