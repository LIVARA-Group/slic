import type { DatasetFamily, GeneratedDataset } from '../../core/dataset/dataset.js';
import {
  type AttachmentDatasetData,
  type AttachmentDatasetOptions,
  generateAttachmentDataset,
  validateAttachmentDataset,
} from '../../generators/attachments/attachment-dataset.js';
import {
  type CryptoDatasetData,
  type CryptoDatasetOptions,
  generateCryptoDataset,
  validateCryptoDataset,
} from '../../generators/crypto/crypto-dataset.js';
import {
  type GraphDatasetData,
  type GraphDatasetOptions,
  generateGraphDataset,
  validateGraphDataset,
} from '../../generators/graph/graph-dataset.js';
import {
  generateHostileDataset,
  type HostileDatasetData,
  type HostileDatasetOptions,
  validateHostileDataset,
} from '../../generators/hostile/hostile-dataset.js';
import {
  generatePersonalDataset,
  type PersonalDatasetData,
  type PersonalDatasetOptions,
} from '../../generators/personal/personal-dataset.js';
import { validatePersonalDataset } from '../../generators/personal/validate-personal-dataset.js';
import {
  generateTextDataset,
  type TextDatasetData,
  type TextDatasetOptions,
  validateTextDataset,
} from '../../generators/text/text-dataset.js';

export interface DatasetDataByFamily {
  'DS-P': PersonalDatasetData;
  'DS-G': GraphDatasetData;
  'DS-T': TextDatasetData;
  'DS-A': AttachmentDatasetData;
  'DS-C': CryptoDatasetData;
  'DS-I': HostileDatasetData;
}

export interface DatasetOptionsByFamily {
  'DS-P': PersonalDatasetOptions;
  'DS-G': GraphDatasetOptions;
  'DS-T': TextDatasetOptions;
  'DS-A': AttachmentDatasetOptions;
  'DS-C': CryptoDatasetOptions;
  'DS-I': HostileDatasetOptions;
}

/** Families whose options have no required member besides the seed. */
type OptionalOptionsFamilies = 'DS-A' | 'DS-C' | 'DS-I';

export type DatasetRequestFor<F extends DatasetFamily> = {
  family: F;
  seed: number;
} & (F extends OptionalOptionsFamilies
  ? { options?: Omit<DatasetOptionsByFamily[F], 'seed'> }
  : { options: Omit<DatasetOptionsByFamily[F], 'seed'> });

export type DatasetRequest = { [F in DatasetFamily]: DatasetRequestFor<F> }[DatasetFamily];

/** Kept for compatibility with earlier callers. */
export type PreparePersonalDatasetRequest = DatasetRequestFor<'DS-P'>;

export type PreparedDataset<F extends DatasetFamily = DatasetFamily> = {
  [K in F]: GeneratedDataset<DatasetDataByFamily[K]>;
}[F];

interface Built {
  dataset: PreparedDataset;
  /** Structural invariants of the family; empty means valid. */
  validate: () => string[];
}

function build(request: DatasetRequest): Built {
  switch (request.family) {
    case 'DS-P': {
      const dataset = generatePersonalDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validatePersonalDataset(dataset.data) };
    }
    case 'DS-G': {
      const dataset = generateGraphDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validateGraphDataset(dataset.data) };
    }
    case 'DS-T': {
      const dataset = generateTextDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validateTextDataset(dataset.data) };
    }
    case 'DS-A': {
      const dataset = generateAttachmentDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validateAttachmentDataset(dataset.data) };
    }
    case 'DS-C': {
      const dataset = generateCryptoDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validateCryptoDataset(dataset.data) };
    }
    case 'DS-I': {
      const dataset = generateHostileDataset({ seed: request.seed, ...request.options });

      return { dataset, validate: () => validateHostileDataset(dataset.data) };
    }
    default:
      throw new RangeError(`Unknown dataset family: ${String(Reflect.get(request, 'family'))}`);
  }
}

/**
 * Generates the requested dataset deterministically for a request whose family
 * is only known at run time. Invalid options throw; nothing is defaulted silently.
 */
export function prepareAnyDataset(request: DatasetRequest): PreparedDataset {
  return build(request).dataset;
}

/** Generates a dataset and checks the structural invariants of its family. */
export function prepareAndValidate(request: DatasetRequest): {
  dataset: PreparedDataset;
  issues: string[];
} {
  const built = build(request);

  return { dataset: built.dataset, issues: built.validate() };
}

/** Typed entry point: the family of the request fixes the type of the result. */
export function prepareDataset<F extends DatasetFamily>(
  request: DatasetRequestFor<F>,
): GeneratedDataset<DatasetDataByFamily[F]>;
export function prepareDataset(request: DatasetRequest): PreparedDataset {
  return prepareAnyDataset(request);
}
