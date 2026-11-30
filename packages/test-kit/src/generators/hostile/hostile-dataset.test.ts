import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import { invalid } from '../../testing/invalid.js';
import {
  calculateHostileDatasetChecksum,
  DOCUMENTED_MIN_HOSTILE_FILES,
  generateHostileDataset,
  HOSTILE_CATEGORIES,
  HOSTILE_MAX_ARCHIVE_ENTRIES,
  HOSTILE_MAX_EXPANSION_BYTES,
  HOSTILE_MAX_FILE_BYTES,
  HOSTILE_MAX_IMAGE_DIMENSION,
  HOSTILE_MAX_NESTING,
  type HostileDatasetData,
  type HostileFile,
  renderHostileFile,
  validateHostileDataset,
} from './hostile-dataset.js';

const SEED = 20261115;
const dataset = generateHostileDataset({ seed: SEED });
const byCategory = (category: string): HostileFile[] =>
  dataset.data.files.filter((file) => file.category === category);
const bytesOf = (file: HostileFile): Buffer => renderHostileFile(file).bytes;

/** Independent minimal ZIP reader (central directory). */
function readZip(
  buffer: Buffer,
): Array<{ name: string; compressed: number; size: number; data: Buffer }> {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));

  if (end < 0) throw new Error('no end of central directory');

  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  const entries = [];

  for (let i = 0; i < count; i += 1) {
    const method = buffer.readUInt16LE(offset + 10);
    const compressed = buffer.readUInt32LE(offset + 20);
    const size = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('latin1');
    const dataStart = local + 30 + buffer.readUInt16LE(local + 26);
    const raw = buffer.subarray(dataStart, dataStart + compressed);

    entries.push({ name, compressed, size, data: method === 8 ? inflateRawSync(raw) : raw });
    offset += 46 + nameLength;
  }

  return entries;
}

function readTarNames(buffer: Buffer): string[] {
  const names: string[] = [];

  for (let offset = 0; offset + 512 <= buffer.length; ) {
    const header = buffer.subarray(offset, offset + 512);

    if (header.every((byte) => byte === 0)) break;

    names.push(header.subarray(0, 100).toString('latin1').replace(/\0.*$/, ''));
    offset += 512 + Math.ceil(Number.parseInt(header.subarray(124, 135).toString(), 8) / 512) * 512;
  }

  return names;
}

describe('generateHostileDataset', () => {
  it('has at least the documented 200 files spread across every category', () => {
    expect(dataset.data.files.length).toBeGreaterThanOrEqual(DOCUMENTED_MIN_HOSTILE_FILES);
    expect(dataset.manifest.recordCounts).toMatchObject({ files: 220, categories: 11 });

    for (const category of HOSTILE_CATEGORIES) {
      expect(byCategory(category)).toHaveLength(20);
    }
  });

  it('every file re-renders to its recorded size and SHA-256', () => {
    expect(validateHostileDataset(dataset.data)).toEqual([]);
  });

  it('enforces the hard safety caps on every file', () => {
    for (const file of dataset.data.files) {
      expect(file.sizeBytes).toBeLessThanOrEqual(HOSTILE_MAX_FILE_BYTES);
      expect(file.declaredExpansionBytes ?? 0).toBeLessThanOrEqual(HOSTILE_MAX_EXPANSION_BYTES);
    }

    expect(dataset.manifest.distribution['bytes.max']).toBeLessThanOrEqual(HOSTILE_MAX_FILE_BYTES);
  });

  it('has no option that raises the caps', () => {
    expect(() => generateHostileDataset({ seed: 1, filesPerCategory: 201 })).toThrow(RangeError);
    // An unknown option is ignored by the type system and by the generator: output still respects the caps.
    const sneaky = generateHostileDataset(
      invalid({ seed: 1, filesPerCategory: 1, maxFileBytes: 1e12 }),
    );

    expect(sneaky.data.files.every((file) => file.sizeBytes <= HOSTILE_MAX_FILE_BYTES)).toBe(true);
  });

  describe('each category really has the structural property it claims', () => {
    it('zip compression analog: very high ratio, bounded expansion', () => {
      for (const file of byCategory('zip-compression-analog')) {
        const [entry] = readZip(bytesOf(file));

        expect(entry?.size).toBe(file.declaredExpansionBytes);
        expect((entry?.size ?? 0) / (entry?.compressed ?? 1)).toBeGreaterThan(100);
        expect(entry?.data.length).toBe(entry?.size);
      }
    });

    it('tar entry-count analog: many entries, all empty', () => {
      for (const file of byCategory('tar-entry-count-analog')) {
        const names = readTarNames(bytesOf(file));

        expect(names.length).toBe(file.params.entries);
        expect(names.length).toBeLessThanOrEqual(HOSTILE_MAX_ARCHIVE_ENTRIES);
      }
    });

    it('nested archive: unwraps to exactly the declared depth', () => {
      for (const file of byCategory('nested-archive')) {
        let current = bytesOf(file);
        let depth = 1;

        for (;;) {
          const [entry] = readZip(current);

          if (entry?.name !== 'inner.zip') break;

          current = entry.data;
          depth += 1;
        }

        expect(depth).toBe(file.params.depth);
        expect(depth).toBeLessThanOrEqual(HOSTILE_MAX_NESTING);
      }
    });

    it('malformed PDF: PDF signature but no valid trailer', () => {
      for (const file of byCategory('malformed-pdf')) {
        const text = bytesOf(file).toString('latin1');

        expect(text.startsWith('%PDF-1.7')).toBe(true);
        expect(
          text.includes('startxref\n999999999') ||
            text.includes('/Length 1000000') ||
            text.includes('/Kids [ 2 0 R ]'),
        ).toBe(true);
      }
    });

    it('malformed Office: a ZIP that cannot be read back cleanly', () => {
      const files = byCategory('malformed-office');
      const truncated = files.filter((file) => file.params.variant === 'truncated');
      const badCrc = files.filter((file) => file.params.variant === 'bad-crc');

      expect(truncated.length + badCrc.length).toBe(files.length);
      expect(truncated.length).toBeGreaterThan(0);
      expect(badCrc.length).toBeGreaterThan(0);

      for (const file of truncated) {
        expect(() => readZip(bytesOf(file))).toThrow(/range|bounds|central directory/i);
      }

      for (const file of badCrc) {
        const bytes = bytesOf(file);

        expect(bytes.readUInt32LE(14)).toBe(0xdeadbeef);
        expect(readZip(bytes)[0]?.name).toBe('[Content_Types].xml');
      }
    });

    it('malformed HTML: deeply nested and never closed', () => {
      for (const file of byCategory('malformed-html')) {
        const html = bytesOf(file).toString();

        expect(html.split('<div>').length - 1).toBe(file.params.depth);
        expect(html).not.toContain('</div>');
      }
    });

    it('polyglot: starts as one format and carries a valid ZIP', () => {
      for (const file of byCategory('polyglot')) {
        const bytes = bytesOf(file);

        expect(
          bytes
            .toString('latin1')
            .startsWith(file.params.variant === 'gif-html' ? 'GIF89a' : '%PDF-'),
        ).toBe(true);
        expect(bytes.includes(Buffer.from([0x50, 0x4b, 0x05, 0x06]))).toBe(true);
      }
    });

    it('oversized image header: declares huge dimensions with no pixel data', () => {
      for (const file of byCategory('oversized-image-header')) {
        const bytes = bytesOf(file);

        expect(bytes.subarray(1, 4).toString()).toBe('PNG');
        expect(bytes.readUInt32BE(16)).toBe(file.params.width);
        expect(bytes.readUInt32BE(20)).toBe(file.params.height);
        expect(bytes.readUInt32BE(16)).toBeLessThanOrEqual(HOSTILE_MAX_IMAGE_DIMENSION);
        expect(bytes.includes(Buffer.from('IDAT'))).toBe(false);
        expect(bytes.length).toBeLessThan(100);
      }
    });

    it('XML entity expansion: the declared expansion matches a real expansion, and external entities point nowhere', () => {
      for (const file of byCategory('xml-entity-expansion')) {
        const xml = bytesOf(file).toString();
        const entities = new Map(
          [...xml.matchAll(/<!ENTITY (e\d+) "([^"]*)">/g)].map((m) => [m[1], m[2]]),
        );
        const expand = (name: string): number =>
          (entities.get(name) ?? '').split(/(&e\d+;)/).reduce((sum, part) => {
            const ref = /^&(e\d+);$/.exec(part);

            return sum + (ref ? expand(defined(ref[1])) : part.length);
          }, 0);

        expect(expand(`e${file.params.levels}`)).toBe(file.declaredExpansionBytes);
        expect(file.declaredExpansionBytes).toBeLessThanOrEqual(HOSTILE_MAX_EXPANSION_BYTES);

        for (const system of xml.matchAll(/SYSTEM "([^"]+)"/g)) {
          expect(system[1]).toBe('file:///nonexistent/slic-sandbox-probe');
        }
      }
    });

    it('path traversal names: entry names escape the extraction root, contents are benign', () => {
      for (const file of byCategory('path-traversal-names')) {
        const bytes = bytesOf(file);
        const names =
          file.params.format === 'tar'
            ? readTarNames(bytes)
            : readZip(bytes).map((entry) => entry.name);

        expect(names.join('|')).toBe(file.params.names);

        for (const name of names) {
          expect(/(^|[\\/])\.\.([\\/]|$)|^\/|^[A-Za-z]:\\/.test(name)).toBe(true);
        }

        expect(bytes.includes('slic-hostile-corpus-probe')).toBe(true);
      }
    });

    it('prompt-injection text: plain text containing instruction-like phrases', () => {
      for (const file of byCategory('prompt-injection-text')) {
        const text = bytesOf(file).toString();

        for (const phrase of String(file.params.phrases).split('|')) {
          expect(text).toContain(phrase);
        }
      }
    });
  });

  describe('determinism', () => {
    it('same seed and configuration give identical data and manifest', () => {
      expect(generateHostileDataset({ seed: SEED })).toEqual(dataset);
    });

    it('different seed, size or a tampered descriptor changes the checksum', () => {
      expect(generateHostileDataset({ seed: SEED + 1 }).manifest.metadata.checksum).not.toBe(
        dataset.manifest.metadata.checksum,
      );
      expect(
        generateHostileDataset({ seed: SEED, filesPerCategory: 19 }).manifest.metadata.checksum,
      ).not.toBe(dataset.manifest.metadata.checksum);

      const [first] = dataset.data.files;
      const tampered: HostileDatasetData = {
        files: [{ ...defined(first), sha256: 'c'.repeat(64) }, ...dataset.data.files.slice(1)],
      };

      expect(calculateHostileDatasetChecksum(SEED, dataset.manifest.parameters, dataset.data)).toBe(
        dataset.manifest.metadata.checksum,
      );
      expect(calculateHostileDatasetChecksum(SEED, dataset.manifest.parameters, tampered)).not.toBe(
        dataset.manifest.metadata.checksum,
      );
      expect(validateHostileDataset(tampered).join()).toMatch(/sha256 differs/);
    });
  });

  it('emits a valid manifest that states it is a scale-capped analogue corpus', () => {
    expect(validateDatasetManifest(dataset.manifest)).toEqual([]);
    expect(dataset.manifest.limitations[0]).toMatch(/Scale-capped analogues/);
    expect(dataset.manifest.parameters).toHaveProperty('caps');
  });

  it('rejects invalid configuration', () => {
    for (const filesPerCategory of [0, -1, 1.5, 201]) {
      expect(() => generateHostileDataset({ seed: 1, filesPerCategory })).toThrow(RangeError);
    }

    expect(() => generateHostileDataset({ seed: -1 })).toThrow(/Seed must be/);
  });
});
