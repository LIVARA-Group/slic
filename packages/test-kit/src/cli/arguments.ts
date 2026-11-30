import { normalizePocId, type PocId } from '../application/registry/adapter-registry.js';
import { DATASET_FAMILIES, type DatasetFamily } from '../core/dataset/dataset.js';
import { MAX_SEED } from '../core/random/seeded-random.js';
import { defined } from '../core/util/defined.js';

/** Seed used when `--seed` is omitted: the one in the POC-01 reproducibility instructions. */
export const DEFAULT_SEED = 20261115;

export type DatasetSize = 'S' | 'M' | 'L';

export interface EnvironmentDeclarationArguments {
  storageType?: string;
  powerMode?: string;
  packageManager?: { name: string; version: string };
  allowIncompleteEnvironment: boolean;
}

export type CliArguments =
  | { command: 'help' }
  | {
      command: 'bench';
      pocId: PocId;
      seed: number;
      size?: DatasetSize;
      family?: DatasetFamily;
      /** Every `--name value` pair; adapter-specific options are validated later against the adapter. */
      options: Record<string, string>;
      environment: EnvironmentDeclarationArguments;
    }
  | { command: 'adapters' }
  | {
      command: 'dataset-generate';
      family: DatasetFamily;
      seed: number;
      size?: DatasetSize;
      options: Record<string, string>;
      includeLargest: boolean;
      out?: string;
    }
  | { command: 'dataset-verify'; manifestPath: string }
  | { command: 'verify'; reportPath: string; skipDatasetRegeneration: boolean }
  | { command: 'ledger-check'; ledgerPath: string; recoveredPath?: string }
  | {
      command: 'selftest';
      out: string;
      seed: number;
      environment: EnvironmentDeclarationArguments;
    };

interface Spec {
  positionals: number;
  values: readonly string[];
  flags: readonly string[];
  /** Accept any other `--name value` pair (adapter options). */
  open?: boolean;
}

interface Parsed {
  positionals: string[];
  options: Record<string, string>;
  flags: Set<string>;
}

const ENVIRONMENT_VALUES = ['storage-type', 'power-mode', 'package-manager'] as const;
const ENVIRONMENT_FLAGS = ['allow-incomplete-environment'] as const;
const SIZES = ['S', 'M', 'L'] as const;

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

function tokenize(spec: Spec, tokens: readonly string[]): Parsed {
  const parsed: Parsed = { positionals: [], options: {}, flags: new Set() };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = defined(tokens[index]);

    if (!token.startsWith('--')) {
      if (parsed.positionals.length >= spec.positionals) {
        throw new UsageError(`Unexpected argument: ${token}`);
      }

      parsed.positionals.push(token);
      continue;
    }

    const name = token.slice(2);

    if (!name) {
      throw new UsageError('Option name cannot be empty');
    }

    if (Object.hasOwn(parsed.options, name) || parsed.flags.has(name)) {
      throw new UsageError(`Duplicate option: --${name}`);
    }

    if (spec.flags.includes(name)) {
      parsed.flags.add(name);
      continue;
    }

    if (!spec.open && !spec.values.includes(name)) {
      throw new UsageError(`Unknown option: --${name}`);
    }

    const value = tokens[index + 1];

    if (value === undefined || value.startsWith('--')) {
      throw new UsageError(`Option --${name} requires a value`);
    }

    if (!value.trim()) {
      throw new UsageError(`--${name} cannot be empty`);
    }

    parsed.options[name] = value;
    index += 1;
  }

  if (parsed.positionals.length < spec.positionals) {
    throw new UsageError('Missing required argument');
  }

  return parsed;
}

function parseCount(
  name: string,
  value: string | undefined,
  maximum = Number.MAX_SAFE_INTEGER,
): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > maximum) {
    throw new UsageError(`--${name} must be a positive integer`);
  }

  return Number(value);
}

function parseSeed(value: string | undefined): number {
  if (value === undefined) return DEFAULT_SEED;

  if (!/^\d+$/.test(value) || Number(value) > MAX_SEED) {
    throw new UsageError(`--seed must be an integer in [0, ${MAX_SEED}]`);
  }

  return Number(value);
}

function parseSize(value: string | undefined): DatasetSize | undefined {
  if (value === undefined) return undefined;

  const size = SIZES.find((item) => item === value);

  if (size === undefined) {
    throw new UsageError('--dataset/--size must be one of: S, M, L');
  }

  return size;
}

function parseFamily(value: string | undefined, message: string): DatasetFamily {
  const family = DATASET_FAMILIES.find((item) => item === value);

  if (family === undefined) {
    throw new UsageError(message);
  }

  return family;
}

function parseEnvironment(parsed: Parsed): EnvironmentDeclarationArguments {
  const environment: EnvironmentDeclarationArguments = {
    allowIncompleteEnvironment: parsed.flags.has('allow-incomplete-environment'),
  };
  const manager = parsed.options['package-manager'];

  if (parsed.options['storage-type'] !== undefined)
    environment.storageType = parsed.options['storage-type'];

  if (parsed.options['power-mode'] !== undefined)
    environment.powerMode = parsed.options['power-mode'];

  if (manager !== undefined) {
    const match = /^([A-Za-z][\w-]*)@(\S+)$/.exec(manager);

    if (!match?.[1] || !match[2]) {
      throw new UsageError('--package-manager must look like name@version, e.g. pnpm@12.21.0');
    }

    environment.packageManager = { name: match[1], version: match[2] };
  }

  return environment;
}

const BENCH_COMMON_VALUES = ['seed', 'dataset', 'family', 'engine', 'out', ...ENVIRONMENT_VALUES];
const DATASET_VALUES = [
  'family',
  'size',
  'seed',
  'records',
  'nodes',
  'documents',
  'degree-distribution',
  'edge-factor',
  'languages',
  'queries',
  'files-per-category',
  'out',
];

export function parseCliArguments(args: readonly string[]): CliArguments {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    return { command: 'help' };
  }

  const [command, ...rest] = args;

  if (command === undefined) {
    return { command: 'help' };
  }

  switch (command) {
    case 'bench': {
      const parsed = tokenize(
        { positionals: 1, values: BENCH_COMMON_VALUES, flags: ENVIRONMENT_FLAGS, open: true },
        rest,
      );
      const pocId = normalizePocId(parsed.positionals[0] ?? '');

      if (!pocId) {
        throw new UsageError(
          'Expected a POC identifier between POC-01 and POC-10, e.g. POC-01 or poc01',
        );
      }

      const size = parseSize(parsed.options.dataset);

      for (const name of ['engine', 'out']) {
        if (parsed.options[name] !== undefined && !parsed.options[name]?.trim()) {
          throw new UsageError(`--${name} cannot be empty`);
        }
      }

      const family =
        parsed.options.family === undefined
          ? undefined
          : parseFamily(
              parsed.options.family,
              `--family must be one of: ${DATASET_FAMILIES.join(', ')}`,
            );

      return {
        command: 'bench',
        pocId,
        seed: parseSeed(parsed.options.seed),
        ...(size ? { size } : {}),
        ...(family ? { family } : {}),
        options: parsed.options,
        environment: parseEnvironment(parsed),
      };
    }
    case 'adapters':
      tokenize({ positionals: 0, values: [], flags: [] }, rest);

      return { command: 'adapters' };
    case 'dataset': {
      const [sub, ...tail] = rest;

      if (sub === 'generate') {
        const parsed = tokenize(
          { positionals: 0, values: DATASET_VALUES, flags: ['include-largest'] },
          tail,
        );
        const family = parseFamily(
          parsed.options.family,
          `--family is required and must be one of: ${DATASET_FAMILIES.join(', ')}`,
        );

        parseCount('records', parsed.options.records, 1_000_000);
        parseCount('nodes', parsed.options.nodes, 10_000_000);
        parseCount('documents', parsed.options.documents, 1_000_000);
        parseCount('queries', parsed.options.queries, 5_000);
        parseCount('files-per-category', parsed.options['files-per-category'], 200);

        const size = parseSize(parsed.options.size);

        return {
          command: 'dataset-generate',
          family,
          seed: parseSeed(parsed.options.seed),
          ...(size ? { size } : {}),
          options: parsed.options,
          includeLargest: parsed.flags.has('include-largest'),
          ...(parsed.options.out ? { out: parsed.options.out } : {}),
        };
      }

      if (sub === 'verify') {
        const parsed = tokenize({ positionals: 1, values: [], flags: [] }, tail);

        return { command: 'dataset-verify', manifestPath: defined(parsed.positionals[0]) };
      }

      throw new UsageError(
        `Unknown dataset subcommand: ${sub ?? '(none)'}; expected generate or verify`,
      );
    }
    case 'verify': {
      const parsed = tokenize(
        { positionals: 1, values: [], flags: ['skip-dataset-regeneration'] },
        rest,
      );

      return {
        command: 'verify',
        reportPath: defined(parsed.positionals[0]),
        skipDatasetRegeneration: parsed.flags.has('skip-dataset-regeneration'),
      };
    }
    case 'ledger': {
      const [sub, ...tail] = rest;

      if (sub !== 'check') {
        throw new UsageError(`Unknown ledger subcommand: ${sub ?? '(none)'}; expected check`);
      }

      const parsed = tokenize({ positionals: 0, values: ['ledger', 'recovered'], flags: [] }, tail);

      if (!parsed.options.ledger) {
        throw new UsageError('--ledger <file> is required');
      }

      return {
        command: 'ledger-check',
        ledgerPath: parsed.options.ledger,
        ...(parsed.options.recovered ? { recoveredPath: parsed.options.recovered } : {}),
      };
    }
    case 'selftest': {
      const parsed = tokenize(
        {
          positionals: 0,
          values: ['out', 'seed', ...ENVIRONMENT_VALUES],
          flags: ENVIRONMENT_FLAGS,
        },
        rest,
      );

      if (!parsed.options.out) {
        throw new UsageError('--out <directory> is required');
      }

      return {
        command: 'selftest',
        out: parsed.options.out,
        seed: parseSeed(parsed.options.seed),
        environment: parseEnvironment(parsed),
      };
    }
    default:
      throw new UsageError(`Unknown command: ${command}`);
  }
}
