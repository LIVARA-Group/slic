import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import { invalid } from '../../testing/invalid.js';
import { contentChunks, renderContent } from '../shared/content.js';
import {
  type AttachmentDatasetData,
  type AttachmentGroup,
  calculateAttachmentDatasetChecksum,
  generateAttachmentDataset,
  renderAttachmentChunks,
  validateAttachmentDataset,
  verifyAttachment,
} from './attachment-dataset.js';

const SEED = 20261115;
const groups: AttachmentGroup[] = [
  { sizeBytes: 1024, count: 1, compressibility: 'compressible' },
  { sizeBytes: 65_536, count: 1, compressibility: 'incompressible' },
  { sizeBytes: { min: 1_024, max: 4_096 }, count: 50, compressibility: 'mixed' },
];
const small = generateAttachmentDataset({ seed: SEED, groups, duplicateCount: 5 });

describe('content rendering', () => {
  it('compressible content compresses well and incompressible content does not', () => {
    const size = 1024 * 1024;
    const compressible = gzipSync(renderContent(7, 'compressible', size)).length / size;
    const incompressible = gzipSync(renderContent(7, 'incompressible', size)).length / size;

    expect(compressible).toBeLessThan(0.05);
    expect(incompressible).toBeGreaterThan(0.99);
  });

  it('is deterministic, exactly sized, and independent of chunk size', () => {
    for (const kind of ['compressible', 'incompressible'] as const) {
      const whole = renderContent(3, kind, 10_001);

      expect(whole.length).toBe(10_001);
      for (const chunkBytes of [1, 7, 777, 4_096, 65_536, 70_000, 1_000_000]) {
        expect(Buffer.concat([...contentChunks(3, kind, 10_001, chunkBytes)])).toEqual(
          Buffer.from(whole),
        );
      }

      expect(renderContent(3, kind, 10_001)).toEqual(whole);
      expect(Buffer.from(renderContent(4, kind, 10_001)).equals(Buffer.from(whole))).toBe(false);
    }
  });

  it('refuses to materialise very large content and invalid sizes', () => {
    expect(() => renderContent(1, 'incompressible', 300 * 1024 * 1024)).toThrow(/stream it/);
    expect(() => [...contentChunks(1, 'incompressible', -1)]).toThrow(RangeError);
    expect(() => [...contentChunks(1, 'incompressible', 10, 0)]).toThrow(RangeError);
  });
});

describe('generateAttachmentDataset', () => {
  it('records sizes, kinds and a SHA-256 that matches the streamed bytes', () => {
    expect(small.data.files).toHaveLength(1 + 1 + 50 + 5);

    for (const file of small.data.files) {
      const hash = createHash('sha256');
      let bytes = 0;

      for (const chunk of renderAttachmentChunks(file, 1_000)) {
        hash.update(chunk);
        bytes += chunk.length;
      }

      expect(bytes).toBe(file.sizeBytes);
      expect(hash.digest('hex')).toBe(file.sha256);
      expect(verifyAttachment(file)).toBe(true);
    }
  });

  it('detects tampered descriptors on verification', () => {
    const [file] = small.data.files;

    expect(file && verifyAttachment({ ...file, contentSeed: file.contentSeed + 1 })).toBe(false);
    expect(file && verifyAttachment({ ...file, sizeBytes: file.sizeBytes + 1 })).toBe(false);
  });

  it('creates hash-identical duplicates that reference real originals', () => {
    const duplicates = small.data.files.filter((file) => file.duplicateOf !== null);

    expect(duplicates).toHaveLength(5);
    expect(small.manifest.recordCounts).toMatchObject({ duplicates: 5, distinctContents: 52 });
    expect(validateAttachmentDataset(small.data)).toEqual([]);

    for (const duplicate of duplicates) {
      const original = small.data.files.find((file) => file.id === duplicate.duplicateOf);

      expect(original?.sha256).toBe(duplicate.sha256);
      expect(duplicate.name).not.toBe(original?.name);
    }
  });

  it('detects broken duplicate metadata', () => {
    const files = small.data.files.map((file) =>
      file.duplicateOf ? { ...file, sha256: 'a'.repeat(64) } : file,
    );

    expect(validateAttachmentDataset({ files }).join()).toMatch(/not hash-identical/);
    expect(
      validateAttachmentDataset({
        files: [{ ...defined(files[0]), duplicateOf: 'att_x' }],
      }).join(),
    ).toMatch(/does not exist/);
  });

  it('follows the documented default matrix (sizes x compressibility, 1000 small files)', () => {
    const { data, manifest } = generateAttachmentDataset({ seed: SEED });
    const named = data.files.filter(
      (file) => file.duplicateOf === null && file.sizeBytes >= 1_024 * 1_024,
    );
    const sizes = [...new Set(named.map((file) => file.sizeBytes))].sort((a, b) => a - b);

    expect(sizes).toEqual([1_048_576, 10_485_760, 52_428_800]);

    for (const size of sizes) {
      expect(
        named
          .filter((file) => file.sizeBytes === size)
          .map((f) => f.compressibility)
          .sort(),
      ).toEqual(['compressible', 'incompressible']);
    }

    const smallFiles = data.files.filter(
      (file) => file.duplicateOf === null && file.sizeBytes <= 16 * 1024,
    );

    expect(smallFiles.length).toBe(1_000 + 2); // 1000 small + the two 1 KiB class files
    expect(manifest.distribution['bytes.max']).toBe(52_428_800);
    expect(validateAttachmentDataset(data)).toEqual([]);
  }, 60_000);

  it('includes the 500 MiB pair only when asked', () => {
    const groupsWithLargest = generateAttachmentDataset({
      seed: 1,
      groups: [{ sizeBytes: 1_024, count: 1, compressibility: 'mixed' }],
    });

    expect(groupsWithLargest.manifest.distribution['bytes.max']).toBe(1_024);
  });

  describe('determinism', () => {
    it('same seed and configuration give identical data and manifest', () => {
      const again = generateAttachmentDataset({ seed: SEED, groups, duplicateCount: 5 });

      expect(again.data).toEqual(small.data);
      expect(again.manifest).toEqual(small.manifest);
    });

    it('different seeds or configuration change the checksum', () => {
      expect(
        generateAttachmentDataset({ seed: SEED + 1, groups, duplicateCount: 5 }).manifest.metadata
          .checksum,
      ).not.toBe(small.manifest.metadata.checksum);
      expect(
        generateAttachmentDataset({ seed: SEED, groups, duplicateCount: 6 }).manifest.metadata
          .checksum,
      ).not.toBe(small.manifest.metadata.checksum);
    });

    it('a changed descriptor changes the checksum', () => {
      const edited: AttachmentDatasetData = {
        files: small.data.files.map((file, i) =>
          i === 0 ? { ...file, sha256: 'b'.repeat(64) } : file,
        ),
      };

      expect(calculateAttachmentDatasetChecksum(SEED, small.manifest.parameters, small.data)).toBe(
        small.manifest.metadata.checksum,
      );
      expect(calculateAttachmentDatasetChecksum(SEED, small.manifest.parameters, edited)).not.toBe(
        small.manifest.metadata.checksum,
      );
    });
  });

  it('emits a valid manifest', () => {
    expect(validateDatasetManifest(small.manifest)).toEqual([]);
    expect(small.manifest.metadata.family).toBe('DS-A');
  });

  describe('rejects invalid configuration', () => {
    it.each([
      ['no groups', { seed: 1, groups: [] }],
      [
        'zero count',
        { seed: 1, groups: [{ sizeBytes: 10, count: 0, compressibility: 'mixed' as const }] },
      ],
      [
        'zero size',
        { seed: 1, groups: [{ sizeBytes: 0, count: 1, compressibility: 'mixed' as const }] },
      ],
      [
        'inverted range',
        {
          seed: 1,
          groups: [{ sizeBytes: { min: 10, max: 5 }, count: 1, compressibility: 'mixed' as const }],
        },
      ],
      [
        'oversized file',
        {
          seed: 1,
          groups: [{ sizeBytes: 2 * 1024 ** 3, count: 1, compressibility: 'mixed' as const }],
        },
      ],
      [
        'oversized total',
        {
          seed: 1,
          groups: [{ sizeBytes: 1024 ** 3, count: 5, compressibility: 'mixed' as const }],
        },
      ],
      [
        'unknown compressibility',
        { seed: 1, groups: [{ sizeBytes: 10, count: 1, compressibility: invalid('x') }] },
      ],
      [
        'negative duplicates',
        {
          seed: 1,
          groups: [{ sizeBytes: 10, count: 1, compressibility: 'mixed' as const }],
          duplicateCount: -1,
        },
      ],
      [
        'duplicates without small originals',
        {
          seed: 1,
          groups: [{ sizeBytes: 2 * 1024 * 1024, count: 1, compressibility: 'mixed' as const }],
          duplicateCount: 1,
        },
      ],
      ['invalid seed', { seed: -1, groups }],
    ])('%s', (_name, options) => {
      expect(() => generateAttachmentDataset(options)).toThrow(/must|required|exceed|need/);
    });
  });
});
