import type { DatasetRequest } from '../application/dataset/prepare-dataset.js';
import type { DatasetFamily } from '../core/dataset/dataset.js';
import { GRAPH_DEGREE_DISTRIBUTIONS } from '../generators/graph/graph-dataset.js';
import { type DatasetSize, UsageError } from './arguments.js';

/** Which command-line options each family accepts (besides --seed, --family and --out). */
const APPLICABLE: Record<DatasetFamily, readonly string[]> = {
  'DS-P': ['size', 'records'],
  'DS-G': ['size', 'nodes', 'degree-distribution', 'edge-factor'],
  'DS-T': ['size', 'documents', 'languages', 'queries'],
  'DS-A': ['include-largest'],
  'DS-C': [],
  'DS-I': ['files-per-category'],
};

// const GENERIC = new Set(['family', 'seed', 'out', 'size']);
const FAMILY_OPTIONS = [
  'records',
  'nodes',
  'documents',
  'degree-distribution',
  'edge-factor',
  'languages',
  'queries',
  'files-per-category',
];

function number(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    throw new UsageError(`--${name} must be a number`);
  }

  return parsed;
}

/**
 * Builds the generation request for a family from command-line input.
 * `defaultSize` applies to families that have S/M/L presets when neither a preset
 * nor an explicit count was given.
 */
export function buildDatasetRequest(
  family: DatasetFamily,
  seed: number,
  input: {
    size?: DatasetSize | undefined;
    options: Record<string, string>;
    includeLargest?: boolean;
  },
  defaultSize: DatasetSize = 'S',
): DatasetRequest {
  const { options } = input;

  for (const name of FAMILY_OPTIONS) {
    if (options[name] !== undefined && !APPLICABLE[family].includes(name)) {
      throw new UsageError(`--${name} does not apply to ${family}`);
    }
  }

  if (input.includeLargest && !APPLICABLE[family].includes('include-largest')) {
    throw new UsageError(`--include-largest does not apply to ${family}`);
  }

  if (input.size !== undefined && !APPLICABLE[family].includes('size')) {
    throw new UsageError(`--size/--dataset does not apply to ${family}`);
  }

  // void GENERIC;

  const sized = (
    countName: string,
  ): { size: DatasetSize } | Record<string, never> | { count: number } => {
    const count = number(options[countName], countName);

    if (count !== undefined && input.size !== undefined) {
      throw new UsageError(`Provide either --size or --${countName}, not both`);
    }

    if (count !== undefined) return { count };

    return { size: input.size ?? defaultSize };
  };

  switch (family) {
    case 'DS-P': {
      const choice = sized('records');

      return { family, seed, options: 'count' in choice ? { recordCount: choice.count } : choice };
    }
    case 'DS-G': {
      const choice = sized('nodes');
      const requestedDegree = options['degree-distribution'];
      const degree = GRAPH_DEGREE_DISTRIBUTIONS.find((item) => item === requestedDegree);

      if (requestedDegree !== undefined && degree === undefined) {
        throw new UsageError(
          `--degree-distribution must be one of: ${GRAPH_DEGREE_DISTRIBUTIONS.join(', ')}`,
        );
      }

      const edgeFactor = number(options['edge-factor'], 'edge-factor');

      return {
        family,
        seed,
        options: {
          ...('count' in choice ? { nodeCount: choice.count } : choice),
          ...(degree ? { degreeDistribution: degree } : {}),
          ...(edgeFactor !== undefined ? { edgeFactor } : {}),
        },
      };
    }
    case 'DS-T': {
      const choice = sized('documents');
      const queries = number(options.queries, 'queries');

      return {
        family,
        seed,
        options: {
          ...('count' in choice ? { documentCount: choice.count } : choice),
          ...(options.languages
            ? { languages: options.languages.split(',').map((language) => language.trim()) }
            : {}),
          ...(queries !== undefined ? { queryCount: queries } : {}),
        },
      };
    }
    case 'DS-A':
      return { family, seed, options: { includeLargest: input.includeLargest ?? false } };
    case 'DS-C':
      return { family, seed };
    case 'DS-I': {
      const files = number(options['files-per-category'], 'files-per-category');

      return { family, seed, options: files !== undefined ? { filesPerCategory: files } : {} };
    }
    default:
      throw new RangeError('Unknown dataset family');
  }
}
