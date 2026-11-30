import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type DatasetRequest,
  type PreparedDataset,
  prepareAnyDataset,
} from '../application/dataset/prepare-dataset.js';
import { verifyDataset } from '../application/dataset/verify-dataset.js';
import {
  restoreAckLedgerWorkflow,
  verifyRecoveredTransactionsWorkflow,
} from '../application/ledger/ack-ledger-workflow.js';
import {
  defaultPocWorkflowDependencies,
  runPocWorkflow,
} from '../application/poc/run-poc-workflow.js';
import {
  type AdapterRegistry,
  createAdapterRegistry,
} from '../application/registry/adapter-registry.js';
import { verifyBenchmarkArtifacts } from '../application/reporting/verify-artifacts.js';
import { runSelfTest } from '../application/selftest/run-selftest.js';
import {
  assessEnvironmentManifest,
  type EnvironmentManifest,
} from '../core/environment/environment-manifest.js';
import { isRecoveredTransactionList } from '../core/ledger/ack-ledger.js';
import {
  collectEnvironmentManifest,
  type EnvironmentDeclarations,
} from '../infrastructure/environment/manifest-collector.js';
import {
  ArtifactExistsError,
  readJsonFile,
  writeJsonFile,
} from '../infrastructure/reporting/json-file.js';
import {
  type CliArguments,
  type EnvironmentDeclarationArguments,
  parseCliArguments,
  UsageError,
} from './arguments.js';
import { buildDatasetRequest } from './dataset-options.js';

/** Process exit codes. */
export const EXIT = {
  OK: 0,
  /** The command line is invalid. */
  USAGE: 1,
  /** The command ran and found a problem: failed operations, failed verification, corrupt ledger, failed self-test. */
  FAILED: 2,
  /** A precondition is unmet and nothing was run: no adapter, incomplete environment, output already exists. */
  PRECONDITION: 3,
  /** Unexpected internal or I/O error. */
  INTERNAL: 4,
} as const;

export interface CliIo {
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
}

export interface CliDependencies {
  registry: AdapterRegistry;
  collectEnvironment: (options: {
    declared: EnvironmentDeclarations;
    storagePath: string;
  }) => EnvironmentManifest;
}

export function defaultCliDependencies(): CliDependencies {
  return {
    // WP-010 registers no adapters. POC work packages add theirs here.
    registry: createAdapterRegistry(),
    collectEnvironment: (options) => collectEnvironmentManifest(options),
  };
}

export const HELP = `
SLIC Test Kit: shared technical-validation harness (WP-010)

Usage:
  test-kit <command> [options]

Commands:
  dataset generate   Generate a dataset and print its manifest
  dataset verify     Regenerate a dataset from a manifest file and compare checksums
  bench <POC-ID>     Run a registered candidate adapter (POC-01 .. POC-10)
  adapters           List registered candidate adapters
  verify <report>    Audit a stored report against its raw results
  ledger check       Check an ACK ledger file, optionally against recovered transactions
  selftest           Validate the harness with a trivial engine
  --help, -h         Show this help

dataset generate:
  --family <DS-P|DS-G|DS-T|DS-A|DS-C|DS-I>   (required)
  --seed <0..4294967295>                      default 20261115
  --size <S|M|L>      DS-P 1k/10k/100k objects, DS-G 10^4/10^5/10^6 nodes, DS-T 10^3/10^4/10^5 documents
  --records <n>       DS-P total objects (instead of --size)
  --nodes <n>  --degree-distribution <uniform|power-law|hub>  --edge-factor <5..20>     DS-G
  --documents <n>  --languages <a,b,c>  --queries <n>                                     DS-T
  --include-largest   DS-A: add the 500 MiB files
  --files-per-category <n>                                                                DS-I
  --out <dir>         also write <dir>/<dataset-id>.manifest.json (never overwritten)

bench <POC-ID> --engine <name> --out <dir>:
  --seed <n>  --dataset <S|M|L>  --family <family>   dataset to benchmark against
  --storage-type <text>  --power-mode <text>  --package-manager <name@version>
                      environment values only the executor can state (doc 05 4.4)
  --allow-incomplete-environment
                      run even if the environment manifest is incomplete; the report is
                      then marked as NOT usable as a technical result
  Adapter-specific options are listed by 'adapters'.

verify <report.json> [--skip-dataset-regeneration]
ledger check --ledger <file> [--recovered <file.json>]
selftest --out <dir> [--seed <n>] [environment options]
adapters

Output: one JSON document on stdout; diagnostics on stderr.

Exit codes:
  0  success
  1  invalid command line
  2  ran, but found a problem (failed operations, failed verification, corrupt ledger, failed self-test)
  3  nothing was run: no adapter registered, incomplete environment, or output already exists
  4  unexpected internal error
`;

function declarations(environment: EnvironmentDeclarationArguments): EnvironmentDeclarations {
  return {
    ...(environment.storageType !== undefined ? { storageType: environment.storageType } : {}),
    ...(environment.powerMode !== undefined ? { powerMode: environment.powerMode } : {}),
    ...(environment.packageManager !== undefined
      ? { packageManager: environment.packageManager }
      : {}),
  };
}

function safeName(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]+/g, '_');
}

/** Dataset parameters come from the user, so their validation failures are usage errors, not internal ones. */
function prepareFromUserInput(request: DatasetRequest): PreparedDataset {
  try {
    return prepareAnyDataset(request);
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) {
      throw new UsageError(error.message);
    }

    throw error;
  }
}

async function execute(
  parsed: CliArguments,
  io: CliIo,
  deps: CliDependencies,
): Promise<{ code: number; result: unknown }> {
  switch (parsed.command) {
    case 'help':
      io.stdout.write(`${HELP.trim()}\n`);

      return { code: EXIT.OK, result: undefined };

    case 'adapters':
      return {
        code: EXIT.OK,
        result: {
          adapters: deps.registry.list().map((adapter) => ({
            pocId: adapter.pocId,
            candidate: adapter.candidate,
            description: adapter.description,
            datasetFamilies: adapter.datasetFamilies,
            options: adapter.optionNames,
          })),
        },
      };

    case 'dataset-generate': {
      const request = buildDatasetRequest(parsed.family, parsed.seed, {
        size: parsed.size,
        options: parsed.options,
        includeLargest: parsed.includeLargest,
      });
      const { manifest } = prepareFromUserInput(request);
      let manifestPath: string | null = null;

      if (parsed.out) {
        manifestPath = join(parsed.out, `${manifest.metadata.id}.manifest.json`);
        await writeJsonFile(manifestPath, manifest);
      }

      return { code: EXIT.OK, result: { manifest, manifestPath } };
    }

    case 'dataset-verify': {
      const verification = verifyDataset(await readJsonFile(parsed.manifestPath));

      return { code: verification.verified ? EXIT.OK : EXIT.FAILED, result: verification };
    }

    case 'verify': {
      const verification = await verifyBenchmarkArtifacts(parsed.reportPath, {
        regenerateDataset: !parsed.skipDatasetRegeneration,
      });

      return { code: verification.verified ? EXIT.OK : EXIT.FAILED, result: verification };
    }

    case 'ledger-check': {
      let restored: Awaited<ReturnType<typeof restoreAckLedgerWorkflow>>;

      try {
        restored = await restoreAckLedgerWorkflow(parsed.ledgerPath);
      } catch (error) {
        return {
          code: EXIT.FAILED,
          result: { valid: false, error: error instanceof Error ? error.message : String(error) },
        };
      }

      const summary = {
        valid: true,
        acknowledgedTransactions: restored.ledger.transactions.length,
        truncatedTail: restored.truncatedTail,
        discardedTailBytes: restored.discardedTailBytes,
      };

      if (!parsed.recoveredPath) {
        return { code: EXIT.OK, result: { ...summary, recoveryCheck: null } };
      }

      const recovered = await readJsonFile(parsed.recoveredPath);

      if (!isRecoveredTransactionList(recovered)) {
        throw new UsageError(
          '--recovered must be a JSON array of { transactionId, recordIds, checksum }',
        );
      }

      const check = await verifyRecoveredTransactionsWorkflow(parsed.ledgerPath, recovered);

      return {
        code: check.passed ? EXIT.OK : EXIT.FAILED,
        result: { ...summary, recoveryCheck: check },
      };
    }

    case 'selftest': {
      const result = await runSelfTest({
        outputDirectory: parsed.out,
        seed: parsed.seed,
        collectEnvironment: () =>
          deps.collectEnvironment({
            declared: declarations(parsed.environment),
            storagePath: parsed.out,
          }),
      });

      return { code: result.passed ? EXIT.OK : EXIT.FAILED, result };
    }

    case 'bench':
      return bench(parsed, io, deps);

    default:
      throw new RangeError('Unknown command');
  }
}

async function bench(
  parsed: Extract<CliArguments, { command: 'bench' }>,
  io: CliIo,
  deps: CliDependencies,
): Promise<{ code: number; result: unknown }> {
  const { pocId, options } = parsed;
  const available = deps.registry.list(pocId);
  const refuse = (message: string, extra: Record<string, unknown> = {}) => ({
    code: EXIT.PRECONDITION,
    result: { ok: false, pocId, error: message, ...extra },
  });

  if (available.length === 0) {
    io.stderr.write(
      `No candidate adapter is registered for ${pocId}. Candidate adapters are delivered by that POC's work package; WP-010 provides only the harness. Nothing was run and no results were produced.\n`,
    );

    return refuse(`no adapter registered for ${pocId}`, { registeredAdapters: [] });
  }

  const engine = options.engine;

  if (!engine) {
    throw new UsageError(
      `--engine is required. Registered for ${pocId}: ${available.map((adapter) => adapter.candidate).join(', ')}`,
    );
  }

  if (!options.out) {
    throw new UsageError('--out <directory> is required');
  }

  const adapter = deps.registry.find(pocId, engine);

  if (!adapter) {
    io.stderr.write(
      `No adapter "${engine}" for ${pocId}. Registered: ${available.map((a) => a.candidate).join(', ')}\n`,
    );

    return refuse(`unknown engine ${engine}`, {
      registeredAdapters: available.map((a) => a.candidate),
    });
  }

  const common = new Set([
    'seed',
    'dataset',
    'family',
    'engine',
    'out',
    'storage-type',
    'power-mode',
    'package-manager',
  ]);
  const unknown = Object.keys(options).filter(
    (name) => !common.has(name) && !adapter.optionNames.includes(name),
  );

  if (unknown.length > 0) {
    throw new UsageError(
      `Unknown option(s) for ${pocId}/${engine}: ${unknown.map((name) => `--${name}`).join(', ')}. Adapter options: ${adapter.optionNames.map((name) => `--${name}`).join(', ') || '(none)'}`,
    );
  }

  const family = parsed.family ?? adapter.datasetFamilies[0];

  if (family === undefined) {
    throw new UsageError(`${pocId}/${engine} declares no dataset family`);
  }

  if (!adapter.datasetFamilies.includes(family)) {
    throw new UsageError(
      `${pocId}/${engine} supports ${adapter.datasetFamilies.join(', ')}, not ${family}`,
    );
  }

  const environment = deps.collectEnvironment({
    declared: declarations(parsed.environment),
    storagePath: options.out,
  });
  const assessment = assessEnvironmentManifest(environment);

  if (!assessment.complete && !parsed.environment.allowIncompleteEnvironment) {
    io.stderr.write(
      `The environment manifest is incomplete (missing: ${assessment.missing.join(', ')}), so a result would not be valid (doc 05 4.4). Declare what only you can state with --storage-type, --power-mode and --package-manager, or pass --allow-incomplete-environment for a run that will be marked as not usable. Nothing was run.\n`,
    );

    return refuse('environment manifest incomplete', { missing: assessment.missing });
  }

  const request = buildDatasetRequest(family, parsed.seed, { size: parsed.size, options: {} }, 'S');
  const dataset = prepareFromUserInput(request);
  const adapterOptions = Object.fromEntries(
    Object.entries(options).filter(([name]) => adapter.optionNames.includes(name)),
  );
  const session = await adapter.prepare({ dataset, options: adapterOptions });

  try {
    await mkdir(options.out, { recursive: true });

    const base = safeName(`${pocId}_${engine}_${dataset.manifest.metadata.id}`);
    const rawOutputPath = join(options.out, `${base}.raw.json`);
    const reportOutputPath = join(options.out, `${base}.report.json`);
    const report = await runPocWorkflow(
      {
        reportId: base,
        pocId,
        scenario: session.scenario,
        candidate: adapter.candidate,
        dataset,
        operationMix: session.operationMix,
        runs: session.runs,
        rawOutputPath,
        reportOutputPath,
      },
      { ...defaultPocWorkflowDependencies, collectEnvironment: () => environment },
    );
    const failedOperations = report.benchmarks.reduce(
      (total, run) => total + run.operations.failed,
      0,
    );

    if (!report.validity.usableAsTechnicalResult) {
      io.stderr.write(
        `Warning: this report is NOT usable as a technical result: ${report.validity.reasons.join('; ')}\n`,
      );
    }

    return {
      code:
        failedOperations > 0 || report.benchmarks.some((run) => run.aborted)
          ? EXIT.FAILED
          : EXIT.OK,
      result: {
        ok: failedOperations === 0,
        pocId,
        candidate: adapter.candidate,
        datasetId: dataset.manifest.metadata.id,
        seed: parsed.seed,
        reportPath: reportOutputPath,
        rawPath: rawOutputPath,
        failedOperations,
        validity: report.validity,
        percentiles: report.pocResults[0]?.percentiles ?? null,
      },
    };
  } finally {
    await session.dispose?.();
  }
}

/**
 * Runs the CLI and returns the process exit code. Results are written to
 * stdout as one JSON document; diagnostics go to stderr.
 */
export async function runCli(
  argv: readonly string[],
  io: CliIo,
  deps: CliDependencies = defaultCliDependencies(),
): Promise<number> {
  let parsed: CliArguments;

  try {
    parsed = parseCliArguments(argv);
  } catch (error) {
    io.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\nUse --help to see available options.\n`,
    );

    return EXIT.USAGE;
  }

  try {
    const { code, result } = await execute(parsed, io, deps);

    if (result !== undefined) {
      io.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    }

    return code;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (error instanceof UsageError) {
      io.stderr.write(`${message}\nUse --help to see available options.\n`);

      return EXIT.USAGE;
    }

    if (error instanceof ArtifactExistsError) {
      io.stderr.write(
        `${message}\nChoose a new output location; existing artifacts are never overwritten.\n`,
      );
      io.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);

      return EXIT.PRECONDITION;
    }

    io.stderr.write(`Error: ${message}\n`);
    io.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);

    return EXIT.INTERNAL;
  }
}
