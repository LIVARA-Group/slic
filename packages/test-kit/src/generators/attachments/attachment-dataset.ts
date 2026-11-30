import type { JsonValue } from '../../core/dataset/canonical-json.js';
import { DatasetChecksum } from '../../core/dataset/checksum.js';
import { createDatasetManifest, type GeneratedDataset } from '../../core/dataset/dataset.js';
import { SeededRandom } from '../../core/random/seeded-random.js';
import { type Compressibility, contentChunks, contentSha256 } from '../shared/content.js';
import { countBy, padId, prefixed, summarize } from '../shared/distribution.js';

export const ATTACHMENT_DATASET_GENERATOR_VERSION = '1.0.0';

const KIB = 1024;
const MIB = 1024 * KIB;

/** POC-02: files of 1 KB, 1 MB, 10 MB, 50 MB (500 MB only "if matrix permits"), compressible and incompressible. */
export const ATTACHMENT_SIZE_CLASSES = [KIB, MIB, 10 * MIB, 50 * MIB] as const;
export const ATTACHMENT_LARGEST_BYTES = 500 * MIB;
/** POC-02: 1000 small files. */
export const ATTACHMENT_SMALL_FILE_COUNT = 1_000;
export const ATTACHMENT_MAX_FILE_BYTES = 1024 * MIB;
export const ATTACHMENT_MAX_TOTAL_BYTES = 4 * 1024 * MIB;

export interface AttachmentGroup {
  sizeBytes: number | { min: number; max: number };
  count: number;
  compressibility: Compressibility | 'mixed';
}

export interface AttachmentDatasetOptions {
  seed: number;
  /** Replaces the documented default matrix. */
  groups?: readonly AttachmentGroup[];
  /** Adds the 500 MiB pair of the default matrix (compressible + incompressible). Ignored when `groups` is given. */
  includeLargest?: boolean;
  /** Hash-identical duplicates of existing small files. The count is not fixed by the documentation. Default 50. */
  duplicateCount?: number;
}

export interface AttachmentFile {
  id: string;
  name: string;
  sizeBytes: number;
  compressibility: Compressibility;
  contentSeed: number;
  /** SHA-256 of the exact bytes produced by {@link renderAttachmentChunks}. */
  sha256: string;
  /** Id of the file whose bytes this one repeats, or null. */
  duplicateOf: string | null;
}

export interface AttachmentDatasetData {
  files: AttachmentFile[];
}

export function defaultAttachmentGroups(includeLargest = false): AttachmentGroup[] {
  const sizes = includeLargest
    ? [...ATTACHMENT_SIZE_CLASSES, ATTACHMENT_LARGEST_BYTES]
    : ATTACHMENT_SIZE_CLASSES;

  return [
    ...sizes.flatMap((sizeBytes): AttachmentGroup[] => [
      { sizeBytes, count: 1, compressibility: 'compressible' },
      { sizeBytes, count: 1, compressibility: 'incompressible' },
    ]),
    {
      sizeBytes: { min: KIB, max: 16 * KIB },
      count: ATTACHMENT_SMALL_FILE_COUNT,
      compressibility: 'mixed',
    },
  ];
}

export function renderAttachmentChunks(
  file: AttachmentFile,
  chunkBytes?: number,
): Generator<Uint8Array> {
  return contentChunks(file.contentSeed, file.compressibility, file.sizeBytes, chunkBytes);
}

/** Recomputes the digest of a file's bytes and compares it with the recorded one. */
export function verifyAttachment(file: AttachmentFile): boolean {
  return contentSha256(file.contentSeed, file.compressibility, file.sizeBytes) === file.sha256;
}

function validateGroups(groups: readonly AttachmentGroup[]): number {
  if (groups.length === 0) {
    throw new RangeError('At least one file group is required');
  }

  let maxTotal = 0;

  for (const group of groups) {
    const { min, max } =
      typeof group.sizeBytes === 'number'
        ? { min: group.sizeBytes, max: group.sizeBytes }
        : group.sizeBytes;

    if (
      !Number.isSafeInteger(min) ||
      !Number.isSafeInteger(max) ||
      min < 1 ||
      max < min ||
      max > ATTACHMENT_MAX_FILE_BYTES
    ) {
      throw new RangeError(
        `File size must be 1..${ATTACHMENT_MAX_FILE_BYTES} bytes with min <= max`,
      );
    }

    if (!Number.isSafeInteger(group.count) || group.count < 1 || group.count > 100_000) {
      throw new RangeError('Group count must be an integer in [1, 100000]');
    }

    if (!['compressible', 'incompressible', 'mixed'].includes(group.compressibility)) {
      throw new RangeError('compressibility must be compressible, incompressible or mixed');
    }

    maxTotal += max * group.count;
  }

  if (maxTotal > ATTACHMENT_MAX_TOTAL_BYTES) {
    throw new RangeError(`Dataset would exceed ${ATTACHMENT_MAX_TOTAL_BYTES} bytes`);
  }

  return maxTotal;
}

export function calculateAttachmentDatasetChecksum(
  seed: number,
  parameters: Record<string, JsonValue>,
  data: AttachmentDatasetData,
): string {
  return new DatasetChecksum({
    family: 'DS-A',
    seed,
    generatorVersion: ATTACHMENT_DATASET_GENERATOR_VERSION,
  })
    .addJson('parameters', parameters)
    .addJsonRecords('files', data.files)
    .digest();
}

export function generateAttachmentDataset(
  options: AttachmentDatasetOptions,
): GeneratedDataset<AttachmentDatasetData> {
  const groups = options.groups ?? defaultAttachmentGroups(options.includeLargest ?? false);
  const duplicateCount = options.duplicateCount ?? 50;

  validateGroups(groups);

  if (!Number.isSafeInteger(duplicateCount) || duplicateCount < 0) {
    throw new RangeError('duplicateCount must be a non-negative integer');
  }

  const random = new SeededRandom(options.seed).fork('files');
  const files: AttachmentFile[] = [];

  for (const group of groups) {
    for (let i = 0; i < group.count; i += 1) {
      const sizeBytes =
        typeof group.sizeBytes === 'number'
          ? group.sizeBytes
          : random.integer(group.sizeBytes.min, group.sizeBytes.max);
      const compressibility: Compressibility =
        group.compressibility === 'mixed'
          ? random.pick(['compressible', 'incompressible'] as const)
          : group.compressibility;
      const contentSeed = random.nextUint32();
      const id = padId('att', files.length);

      files.push({
        id,
        name: `attachments/${id}.bin`,
        sizeBytes,
        compressibility,
        contentSeed,
        sha256: contentSha256(contentSeed, compressibility, sizeBytes),
        duplicateOf: null,
      });
    }
  }

  const originals = files.filter((file) => file.sizeBytes <= MIB);

  if (duplicateCount > 0 && originals.length === 0) {
    throw new RangeError('Duplicates need at least one file of 1 MiB or smaller');
  }

  const pickRandom = new SeededRandom(options.seed).fork('duplicates');

  for (let i = 0; i < duplicateCount; i += 1) {
    const original = pickRandom.pick(originals);
    const id = padId('att', files.length);

    files.push({
      ...original,
      id,
      name: `attachments/dup_${String(i + 1).padStart(6, '0')}.bin`,
      duplicateOf: original.id,
    });
  }

  const data: AttachmentDatasetData = { files };
  const parameters: Record<string, JsonValue> = {
    groups: groups.map((group) => ({
      sizeBytes:
        typeof group.sizeBytes === 'number'
          ? group.sizeBytes
          : { min: group.sizeBytes.min, max: group.sizeBytes.max },
      count: group.count,
      compressibility: group.compressibility,
    })),
    includeLargest: options.groups ? null : (options.includeLargest ?? false),
    duplicateCount,
  };
  const sizes = summarize(files.map((file) => file.sizeBytes));
  const distinct = new Set(files.map((file) => file.sha256));

  return {
    data,
    manifest: createDatasetManifest({
      family: 'DS-A',
      seed: options.seed,
      generatorVersion: ATTACHMENT_DATASET_GENERATOR_VERSION,
      checksum: calculateAttachmentDatasetChecksum(options.seed, parameters, data),
      parameters,
      recordCounts: {
        files: files.length,
        distinctContents: distinct.size,
        duplicates: duplicateCount,
      },
      distribution: {
        'bytes.total': sizes.total,
        'bytes.min': sizes.min,
        'bytes.max': sizes.max,
        ...prefixed(
          'compressibility',
          countBy(files, (file) => file.compressibility),
        ),
        ...prefixed(
          'sizeClass',
          countBy(files, (file) =>
            file.sizeBytes <= 16 * KIB ? '<=16KiB' : `${file.sizeBytes / MIB}MiB`,
          ),
        ),
      },
      limitations: [
        'Content is derived on demand from (contentSeed, compressibility, size); only descriptors and SHA-256 digests are stored.',
        'The 500 MiB class is excluded unless includeLargest is set ("if matrix permits").',
        'The number of hash-identical duplicates and the small-file size range (1-16 KiB) are not fixed by the documentation.',
        'Compressible content is repeated text with a 16 KiB period; real-world compression ratios will differ.',
        'Total size per device ("a declared multi-GB budget") is a parameter of the executor, not of the generator.',
      ],
    }),
  };
}

/** Structural invariants of DS-A data. Returns issues; empty means valid. Does not re-hash content. */
export function validateAttachmentDataset(data: AttachmentDatasetData): string[] {
  const issues: string[] = [];
  const byId = new Map(data.files.map((file) => [file.id, file]));

  if (byId.size !== data.files.length) issues.push('duplicate file ids');

  for (const file of data.files) {
    if (!/^[a-f0-9]{64}$/.test(file.sha256)) issues.push(`${file.id}: invalid sha256`);

    if (file.duplicateOf !== null) {
      const original = byId.get(file.duplicateOf);

      if (!original) {
        issues.push(`${file.id}: duplicateOf ${file.duplicateOf} does not exist`);
      } else if (original.sha256 !== file.sha256 || original.sizeBytes !== file.sizeBytes) {
        issues.push(`${file.id}: duplicate is not hash-identical to its original`);
      }
    }
  }

  return issues;
}
