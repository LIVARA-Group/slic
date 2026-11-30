import { canonicalJson, type JsonValue } from './canonical-json.js';
import { DatasetChecksum } from './checksum.js';

export const DATASET_FAMILIES = ['DS-P', 'DS-G', 'DS-T', 'DS-A', 'DS-C', 'DS-I'] as const;

/**
 * Documented dataset families (05_Technical_Validation_and_POCs §4.3):
 * DS-P Personal objects, DS-G graphs, DS-T text + gold queries,
 * DS-A attachments, DS-C crypto, DS-I hostile files.
 */
export type DatasetFamily = (typeof DATASET_FAMILIES)[number];

export function isDatasetFamily(value: unknown): value is DatasetFamily {
  return typeof value === 'string' && (DATASET_FAMILIES as readonly string[]).includes(value);
}

export interface DatasetMetadata {
  id: string;
  family: DatasetFamily;
  seed: number;
  generatorVersion: string;
  checksum: string;
}

/** Record counts keyed by record kind (for example `notes`, `edges`). */
export type DatasetRecordCounts = Record<string, number>;

export interface DatasetManifest {
  schemaVersion: 1;
  metadata: DatasetMetadata;
  /** Generator inputs. Together with the seed and generator version they regenerate the dataset. */
  parameters: Record<string, JsonValue>;
  recordCounts: DatasetRecordCounts;
  /** Observed (not target) distribution measurements of the generated data. */
  distribution: Record<string, number>;
  /** Known ways in which this dataset falls short of, or deviates from, the documented specification. */
  limitations: string[];
}

export interface GeneratedDataset<T> {
  data: T;
  manifest: DatasetManifest;
}

export interface DatasetChecksumInput {
  family: DatasetFamily;
  seed: number;
  generatorVersion: string;
  data: unknown;
}

interface ManifestBase {
  family: DatasetFamily;
  seed: number;
  generatorVersion: string;
  recordCounts: DatasetRecordCounts;
  distribution?: Record<string, number>;
  parameters?: Record<string, JsonValue>;
  limitations?: readonly string[];
}

export type CreateDatasetManifestOptions = ManifestBase &
  (
    | { data: unknown; checksum?: undefined }
    /** Streaming generators supply a checksum built with {@link DatasetChecksum}. */
    | { checksum: string; data?: undefined }
  );

/** Checksum of a plain JSON-compatible dataset (canonical, key-order independent). */
export function calculateDatasetChecksum(input: DatasetChecksumInput): string {
  return new DatasetChecksum({
    family: input.family,
    seed: input.seed,
    generatorVersion: input.generatorVersion,
  })
    .addJson('data', input.data)
    .digest();
}

export function datasetIdFor(family: DatasetFamily, seed: number, checksum: string): string {
  return `${family}-${seed}-${checksum.slice(0, 12)}`;
}

export function createDatasetManifest(input: CreateDatasetManifestOptions): DatasetManifest {
  const checksum =
    input.checksum ??
    calculateDatasetChecksum({
      family: input.family,
      seed: input.seed,
      generatorVersion: input.generatorVersion,
      data: input.data,
    });

  return {
    schemaVersion: 1,
    metadata: {
      id: datasetIdFor(input.family, input.seed, checksum),
      family: input.family,
      seed: input.seed,
      generatorVersion: input.generatorVersion,
      checksum,
    },
    parameters: input.parameters ?? {},
    recordCounts: input.recordCounts,
    distribution: input.distribution ?? {},
    limitations: [...(input.limitations ?? [])],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Structural validation of an untrusted manifest. Returns human-readable issues; empty means valid. */
export function validateDatasetManifest(value: unknown): string[] {
  const issues: string[] = [];

  if (!isRecord(value)) {
    return ['dataset manifest must be an object'];
  }

  if (value.schemaVersion !== 1) {
    issues.push('dataset manifest schemaVersion must be 1');
  }

  const metadata = value.metadata;

  if (!isRecord(metadata)) {
    issues.push('dataset manifest metadata must be an object');
  } else {
    if (!isDatasetFamily(metadata.family)) {
      issues.push('dataset metadata.family is not a documented family');
    }

    if (
      typeof metadata.seed !== 'number' ||
      !Number.isInteger(metadata.seed) ||
      metadata.seed < 0 ||
      metadata.seed > 0xffffffff
    ) {
      issues.push('dataset metadata.seed must be an integer in [0, 4294967295]');
    }

    if (typeof metadata.generatorVersion !== 'string' || metadata.generatorVersion.length === 0) {
      issues.push('dataset metadata.generatorVersion must be a non-empty string');
    }

    if (typeof metadata.checksum !== 'string' || !/^[a-f0-9]{64}$/.test(metadata.checksum)) {
      issues.push('dataset metadata.checksum must be a SHA-256 hex digest');
    } else if (
      isDatasetFamily(metadata.family) &&
      typeof metadata.seed === 'number' &&
      metadata.id !== datasetIdFor(metadata.family, metadata.seed, metadata.checksum)
    ) {
      issues.push('dataset metadata.id does not match family, seed and checksum');
    }
  }

  if (!isRecord(value.recordCounts)) {
    issues.push('dataset recordCounts must be an object');
  } else {
    for (const [kind, count] of Object.entries(value.recordCounts)) {
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
        issues.push(`dataset recordCounts.${kind} must be a non-negative integer`);
      }
    }
  }

  if (!isRecord(value.distribution)) {
    issues.push('dataset distribution must be an object');
  } else {
    for (const [key, measurement] of Object.entries(value.distribution)) {
      if (typeof measurement !== 'number' || !Number.isFinite(measurement)) {
        issues.push(`dataset distribution.${key} must be a finite number`);
      }
    }
  }

  if (!isRecord(value.parameters)) {
    issues.push('dataset parameters must be an object');
  } else {
    try {
      canonicalJson(value.parameters);
    } catch (error) {
      issues.push(
        `dataset parameters must be JSON-compatible: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (
    !Array.isArray(value.limitations) ||
    value.limitations.some((item) => typeof item !== 'string')
  ) {
    issues.push('dataset limitations must be an array of strings');
  }

  return issues;
}

/** Type guard: true when `value` passes {@link validateDatasetManifest}. */
export function isDatasetManifest(value: unknown): value is DatasetManifest {
  return validateDatasetManifest(value).length === 0;
}
