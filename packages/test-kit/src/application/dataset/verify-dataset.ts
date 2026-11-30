import type { JsonValue } from '../../core/dataset/canonical-json.js';
import {
  type DatasetManifest,
  isDatasetManifest,
  validateDatasetManifest,
} from '../../core/dataset/dataset.js';
import {
  ATTACHMENT_DATASET_GENERATOR_VERSION,
  type AttachmentGroup,
} from '../../generators/attachments/attachment-dataset.js';
import { CRYPTO_DATASET_GENERATOR_VERSION } from '../../generators/crypto/crypto-dataset.js';
import {
  GRAPH_DATASET_GENERATOR_VERSION,
  GRAPH_DEGREE_DISTRIBUTIONS,
} from '../../generators/graph/graph-dataset.js';
import { HOSTILE_DATASET_GENERATOR_VERSION } from '../../generators/hostile/hostile-dataset.js';
import { PERSONAL_DATASET_GENERATOR_VERSION } from '../../generators/personal/personal-dataset.js';
import { TEXT_DATASET_GENERATOR_VERSION } from '../../generators/text/text-dataset.js';
import { type DatasetRequest, prepareAndValidate } from './prepare-dataset.js';

export const CURRENT_GENERATOR_VERSIONS = {
  'DS-P': PERSONAL_DATASET_GENERATOR_VERSION,
  'DS-G': GRAPH_DATASET_GENERATOR_VERSION,
  'DS-T': TEXT_DATASET_GENERATOR_VERSION,
  'DS-A': ATTACHMENT_DATASET_GENERATOR_VERSION,
  'DS-C': CRYPTO_DATASET_GENERATOR_VERSION,
  'DS-I': HOSTILE_DATASET_GENERATOR_VERSION,
} as const;

type Parameters = DatasetManifest['parameters'];

// Typed readers over the untyped parameters of a manifest: a value of the wrong type is treated as absent.
function number(parameters: Parameters, key: string): number | undefined {
  const value = parameters[key];

  return typeof value === 'number' ? value : undefined;
}

function text(parameters: Parameters, key: string): string | undefined {
  const value = parameters[key];

  return typeof value === 'string' ? value : undefined;
}

function boolean(parameters: Parameters, key: string): boolean | undefined {
  const value = parameters[key];

  return typeof value === 'boolean' ? value : undefined;
}

function isString(value: JsonValue | undefined): value is string {
  return typeof value === 'string';
}

function isNumber(value: JsonValue | undefined): value is number {
  return typeof value === 'number';
}

function strings(parameters: Parameters, key: string): string[] | undefined {
  const value = parameters[key];

  if (!Array.isArray(value)) return undefined;

  const items = value.filter(isString);

  return items.length === value.length ? items : undefined;
}

function numbers(parameters: Parameters, key: string): number[] | undefined {
  const value = parameters[key];

  if (!Array.isArray(value)) return undefined;

  const items = value.filter(isNumber);

  return items.length === value.length ? items : undefined;
}

function isRecord(value: JsonValue | undefined): value is { [key: string]: JsonValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function groups(parameters: Parameters): AttachmentGroup[] | undefined {
  const value = parameters.groups;

  if (!Array.isArray(value)) return undefined;

  const result: AttachmentGroup[] = [];

  for (const item of value) {
    if (!isRecord(item)) return undefined;

    const { sizeBytes, count, compressibility } = item;
    const range = isRecord(sizeBytes) ? sizeBytes : null;
    const size =
      typeof sizeBytes === 'number'
        ? sizeBytes
        : typeof range?.min === 'number' && typeof range.max === 'number'
          ? { min: range.min, max: range.max }
          : undefined;

    if (
      size === undefined ||
      typeof count !== 'number' ||
      (compressibility !== 'compressible' &&
        compressibility !== 'incompressible' &&
        compressibility !== 'mixed')
    ) {
      return undefined;
    }

    result.push({ sizeBytes: size, count, compressibility });
  }

  return result;
}

/** Drops keys whose value is `undefined`, so that optional generator options stay absent rather than undefined. */
function present<T extends object>(value: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  const result: { [K in keyof T]?: Exclude<T[K], undefined> } = {};

  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined) {
      Reflect.set(result, key, item);
    }
  }

  return result;
}

/** Rebuilds the generation request recorded in a manifest. */
export function requestFromManifest(manifest: DatasetManifest): DatasetRequest {
  const { family, seed } = manifest.metadata;
  const p = manifest.parameters;
  const size = text(p, 'size');
  const preset = size === 'S' || size === 'M' || size === 'L' ? size : undefined;

  switch (family) {
    case 'DS-P':
      return {
        family,
        seed,
        options: present({
          size: preset,
          recordCount: preset ? undefined : number(p, 'recordCount'),
          revisionZipfExponent: number(p, 'revisionZipfExponent'),
          sourceShare: number(p, 'sourceShare'),
        }),
      };
    case 'DS-G': {
      const distribution = GRAPH_DEGREE_DISTRIBUTIONS.find(
        (item) => item === text(p, 'degreeDistribution'),
      );

      return {
        family,
        seed,
        options: present({
          size: preset,
          nodeCount: preset ? undefined : number(p, 'nodeCount'),
          degreeDistribution: distribution,
          edgeFactor: number(p, 'edgeFactor'),
          powerLawExponent: number(p, 'powerLawExponent'),
          temporalFraction: number(p, 'temporalFraction'),
          hubCount: distribution === 'hub' ? number(p, 'hubCount') : undefined,
          hubDegree: distribution === 'hub' ? number(p, 'hubDegree') : undefined,
        }),
      };
    }
    case 'DS-T':
      return {
        family,
        seed,
        options: present({
          size: preset,
          documentCount: preset ? undefined : number(p, 'documentCount'),
          languages: strings(p, 'languages'),
          queryCount: number(p, 'queryCount'),
        }),
      };
    case 'DS-A': {
      const includeLargest = boolean(p, 'includeLargest');

      return {
        family,
        seed,
        options: present({
          groups: includeLargest === undefined ? groups(p) : undefined,
          includeLargest,
          duplicateCount: number(p, 'duplicateCount'),
        }),
      };
    }
    case 'DS-C':
      return {
        family,
        seed,
        options: present({
          objectSizes: numbers(p, 'objectSizes'),
          objectsPerSize: number(p, 'objectsPerSize'),
          encryptionCount: number(p, 'encryptionCount'),
          simulatedObjectCount: number(p, 'simulatedObjectCount'),
          deviceCount: number(p, 'deviceCount'),
          deviceEventCount: number(p, 'deviceEventCount'),
        }),
      };
    case 'DS-I':
      return {
        family,
        seed,
        options: present({ filesPerCategory: number(p, 'filesPerCategory') }),
      };
    default:
      throw new RangeError('Unknown dataset family');
  }
}

export interface DatasetVerification {
  /** True when regenerating from the manifest reproduces the recorded checksum and the data is structurally valid. */
  verified: boolean;
  datasetId: string;
  expectedChecksum: string;
  actualChecksum: string | null;
  reasons: string[];
}

/**
 * Regenerates a dataset from its manifest (family, seed, generator version,
 * parameters) and compares checksums. This is how a second engineer proves
 * that they hold the same dataset.
 */
export function verifyDataset(manifest: unknown): DatasetVerification {
  if (!isDatasetManifest(manifest)) {
    return {
      verified: false,
      datasetId: 'unknown',
      expectedChecksum: '',
      actualChecksum: null,
      reasons: validateDatasetManifest(manifest),
    };
  }

  const { metadata } = manifest;
  const base = { datasetId: metadata.id, expectedChecksum: metadata.checksum };
  const current = CURRENT_GENERATOR_VERSIONS[metadata.family];

  if (metadata.generatorVersion !== current) {
    return {
      verified: false,
      ...base,
      actualChecksum: null,
      reasons: [
        `manifest was produced by generator ${metadata.generatorVersion}; this build contains ${current} and cannot regenerate it`,
      ],
    };
  }

  let regenerated: ReturnType<typeof prepareAndValidate>;

  try {
    regenerated = prepareAndValidate(requestFromManifest(manifest));
  } catch (error) {
    return {
      verified: false,
      ...base,
      actualChecksum: null,
      reasons: [`regeneration failed: ${error instanceof Error ? error.message : String(error)}`],
    };
  }

  const actual = regenerated.dataset.manifest.metadata.checksum;
  const reasons: string[] = [];

  if (actual !== metadata.checksum) {
    reasons.push(`checksum mismatch: manifest ${metadata.checksum}, regenerated ${actual}`);
  }

  reasons.push(...regenerated.issues.map((issue) => `structural: ${issue}`));

  return { verified: reasons.length === 0, ...base, actualChecksum: actual, reasons };
}
