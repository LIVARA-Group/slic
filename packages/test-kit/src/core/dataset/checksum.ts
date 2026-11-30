import { createHash, type Hash } from 'node:crypto';
import { endianness } from 'node:os';
import { canonicalJson } from './canonical-json.js';

export const DATASET_CHECKSUM_SCHEMA = 'slic-dataset-checksum/v1';

export interface DatasetChecksumHeader {
  family: string;
  seed: number;
  generatorVersion: string;
}

export type HashableTypedArray = Uint8Array | Uint16Array | Uint32Array | Int32Array | Float64Array;

function typeName(array: HashableTypedArray): string {
  if (array instanceof Float64Array) return 'f64';
  if (array instanceof Int32Array) return 'i32';
  if (array instanceof Uint32Array) return 'u32';
  if (array instanceof Uint16Array) return 'u16';

  return 'u8';
}

/**
 * Incremental SHA-256 over a dataset. Each section is framed with its name and
 * length, so two different datasets can never serialise to the same byte
 * stream, and large datasets never have to be held as one string.
 *
 * Sections must be added in a fixed order by the generator; the order is part
 * of the checksum contract of a generator version.
 */
export class DatasetChecksum {
  private readonly hash: Hash;
  private finished = false;

  constructor(header: DatasetChecksumHeader) {
    this.hash = createHash('sha256');
    this.hash.update(`${DATASET_CHECKSUM_SCHEMA}\n${canonicalJson(header)}\n`, 'utf8');
  }

  private assertOpen(): void {
    if (this.finished) {
      throw new Error('Dataset checksum has already been finalised');
    }
  }

  /** One JSON value (canonical form) as a named section. */
  addJson(section: string, value: unknown): this {
    this.assertOpen();

    const payload = canonicalJson(value);

    this.hash.update(`json:${section}:${Buffer.byteLength(payload, 'utf8')}\n`, 'utf8');
    this.hash.update(payload, 'utf8');
    this.hash.update('\n', 'utf8');

    return this;
  }

  /** A sequence of JSON records; each record is individually length-framed. */
  addJsonRecords(section: string, records: Iterable<unknown>): this {
    this.assertOpen();
    this.hash.update(`records:${section}\n`, 'utf8');

    let count = 0;

    for (const record of records) {
      const payload = canonicalJson(record);

      this.hash.update(`${Buffer.byteLength(payload, 'utf8')}:`, 'utf8');
      this.hash.update(payload, 'utf8');
      this.hash.update('\n', 'utf8');
      count += 1;
    }

    this.hash.update(`end:${section}:${count}\n`, 'utf8');

    return this;
  }

  /** Raw bytes as a named section. */
  addBytes(section: string, bytes: Uint8Array): this {
    this.assertOpen();
    this.hash.update(`bytes:${section}:${bytes.byteLength}\n`, 'utf8');
    this.hash.update(bytes);
    this.hash.update('\n', 'utf8');

    return this;
  }

  /** A typed array, hashed as explicit little-endian bytes. */
  addTypedArray(section: string, array: HashableTypedArray): this {
    this.assertOpen();

    if (endianness() !== 'LE') {
      throw new Error('Typed-array dataset checksums require a little-endian platform');
    }

    this.hash.update(`${typeName(array)}:${section}:${array.length}\n`, 'utf8');
    this.hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
    this.hash.update('\n', 'utf8');

    return this;
  }

  digest(): string {
    this.assertOpen();
    this.finished = true;

    return this.hash.digest('hex');
  }
}
