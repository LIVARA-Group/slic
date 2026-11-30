import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assessEnvironmentManifest,
  type EnvironmentManifest,
} from '../../core/environment/environment-manifest.js';
import { checkAckLedger, type RecoveredTransaction } from '../../core/ledger/ack-ledger.js';
import { validateBenchmarkReport } from '../../core/results/report-validation.js';
import { collectEnvironmentManifest } from '../../infrastructure/environment/manifest-collector.js';
import { readBenchmarkReport } from '../../infrastructure/reporting/report-writer.js';
import {
  type DatasetRequest,
  prepareAnyDataset,
  prepareDataset,
} from '../dataset/prepare-dataset.js';
import { verifyDataset } from '../dataset/verify-dataset.js';
import {
  acknowledgeTransactionWorkflow,
  restoreAckLedgerWorkflow,
} from '../ledger/ack-ledger-workflow.js';
import { defaultPocWorkflowDependencies, runPocWorkflow } from '../poc/run-poc-workflow.js';
import { verifyBenchmarkArtifacts } from '../reporting/verify-artifacts.js';

export interface SelfTestCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface SelfTestResult {
  /** True only if every check passed. A passing self-test says the harness works; it says nothing about any candidate. */
  passed: boolean;
  seed: number;
  checks: SelfTestCheck[];
  artifacts: { report: string; raw: string };
  environmentComplete: boolean;
}

export interface SelfTestRequest {
  outputDirectory: string;
  seed: number;
  collectEnvironment?: () => EnvironmentManifest;
}

/** One small request per family, for determinism checks. */
export function selfTestDatasetRequests(seed: number): DatasetRequest[] {
  return [
    { family: 'DS-P', seed, options: { recordCount: 100 } },
    { family: 'DS-G', seed, options: { nodeCount: 200, degreeDistribution: 'power-law' } },
    { family: 'DS-T', seed, options: { documentCount: 200, queryCount: 14 } },
    {
      family: 'DS-A',
      seed,
      options: {
        groups: [{ sizeBytes: { min: 100, max: 2_000 }, count: 10, compressibility: 'mixed' }],
        duplicateCount: 2,
      },
    },
    {
      family: 'DS-C',
      seed,
      options: {
        objectSizes: [1_024],
        objectsPerSize: 1,
        encryptionCount: 1_000,
        simulatedObjectCount: 20,
      },
    },
    { family: 'DS-I', seed, options: { filesPerCategory: 2 } },
  ];
}

async function check(
  checks: SelfTestCheck[],
  name: string,
  run: () => Promise<string> | string,
): Promise<void> {
  try {
    checks.push({ name, passed: true, detail: await run() });
  } catch (error) {
    checks.push({
      name,
      passed: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

function expectThat(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** A deliberately trivial in-memory key-value "engine" whose only job is to give the harness something to measure. */
function createTrivialEngine() {
  const store = new Map<string, string>();

  return {
    put: (key: string, value: string) => void store.set(key, value),
    get: (key: string) => store.get(key),
    size: () => store.size,
  };
}

export async function runSelfTest(request: SelfTestRequest): Promise<SelfTestResult> {
  const checks: SelfTestCheck[] = [];
  const collect = request.collectEnvironment ?? (() => collectEnvironmentManifest());
  const reportPath = join(request.outputDirectory, 'selftest-report.json');
  const rawPath = join(request.outputDirectory, 'selftest-raw.json');
  let environmentComplete = false;

  await mkdir(request.outputDirectory, { recursive: true });

  await check(
    checks,
    'dataset families are deterministic, seed-sensitive and reproducible from their manifests',
    () => {
      const lines: string[] = [];

      for (const dataset of selfTestDatasetRequests(request.seed)) {
        const first = prepareAnyDataset(dataset);
        const second = prepareAnyDataset(dataset);
        const other = prepareAnyDataset({ ...dataset, seed: request.seed + 1 });

        expectThat(
          first.manifest.metadata.checksum === second.manifest.metadata.checksum,
          `${dataset.family}: same seed gave different checksums`,
        );
        expectThat(
          first.manifest.metadata.checksum !== other.manifest.metadata.checksum,
          `${dataset.family}: different seeds gave the same checksum`,
        );

        const verification = verifyDataset(first.manifest);

        expectThat(verification.verified, `${dataset.family}: ${verification.reasons.join('; ')}`);
        lines.push(dataset.family);
      }

      return `verified ${lines.join(', ')}`;
    },
  );

  await check(
    checks,
    'ACK ledger recovers acknowledged transactions after a torn write, and its checker can fail',
    async () => {
      const directory = await mkdtemp(join(tmpdir(), 'slic-selftest-ledger-'));

      try {
        const path = join(directory, 'ledger.jsonl');
        const engine = new Map<string, string[]>();

        for (let i = 0; i < 20; i += 1) {
          const ids = [`rec-${i}-a`, `rec-${i}-b`];

          await acknowledgeTransactionWorkflow(path, { transactionId: `tx-${i}`, recordIds: ids });
          engine.set(`tx-${i}`, ids);
        }

        // Crash while writing the next entry: a torn, unterminated line.
        await appendFile(path, '{"transactionId":"tx-20","acknowledgedAt":"2026-');

        const restored = await restoreAckLedgerWorkflow(path);

        expectThat(restored.truncatedTail, 'torn tail was not detected');
        expectThat(
          restored.ledger.transactions.length === 20,
          'torn entry must not be acknowledged',
        );

        const recovered: RecoveredTransaction[] = restored.ledger.transactions.map((entry) => ({
          transactionId: entry.transactionId,
          recordIds: engine.get(entry.transactionId) ?? [],
          checksum: entry.checksum,
        }));

        expectThat(checkAckLedger(restored.ledger, recovered).passed, 'intact recovery must pass');

        // Negative controls: the checker must catch a lost and a half-applied transaction.
        const lost = checkAckLedger(restored.ledger, recovered.slice(1));
        const half = checkAckLedger(
          restored.ledger,
          recovered.map((entry, i) =>
            i === 3 ? { ...entry, recordIds: entry.recordIds.slice(1) } : entry,
          ),
        );

        expectThat(
          !lost.passed && lost.issues[0]?.type === 'missing',
          'checker failed to detect a lost transaction',
        );
        expectThat(
          !half.passed && half.issues[0]?.type === 'incomplete',
          'checker failed to detect a half-applied transaction',
        );

        return '20 acknowledged, torn tail ignored, lost and half-applied transactions detected';
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  );

  await check(
    checks,
    'benchmark -> raw results -> report pipeline with a trivial engine, then artifact verification',
    async () => {
      const engine = createTrivialEngine();
      const dataset = prepareDataset({
        family: 'DS-P',
        seed: request.seed,
        options: { recordCount: 100 },
      });
      const report = await runPocWorkflow(
        {
          reportId: `selftest-${request.seed}`,
          pocId: 'SELFTEST',
          scenario: 'harness-selftest',
          candidate: 'trivial-in-memory-engine',
          dataset,
          operationMix: { put: 0.5, get: 0.5 },
          runs: [
            {
              benchmark: { name: 'trivial-put', warmupIterations: 2, iterations: 30 },
              operation: ({ iteration, worker }) => engine.put(`k-${iteration}-${worker}`, 'v'),
            },
            {
              benchmark: {
                name: 'trivial-get-concurrent',
                warmupIterations: 2,
                iterations: 30,
                concurrency: 4,
              },
              operation: () => {
                if (engine.get('k-0-0') !== 'v') throw new Error('trivial engine lost a value');
              },
            },
          ],
          rawOutputPath: rawPath,
          reportOutputPath: reportPath,
          purpose: 'harness-selftest',
        },
        {
          ...defaultPocWorkflowDependencies,
          collectEnvironment: () => {
            const environment = collect();

            environmentComplete = assessEnvironmentManifest(environment).complete;

            return environment;
          },
        },
      );

      expectThat(report.purpose === 'harness-selftest', 'report must be labelled as a self-test');
      expectThat(
        !report.validity.usableAsTechnicalResult,
        'a self-test must never count as a technical result',
      );
      expectThat(
        report.pocResults[0]?.runs.every((run) => run.operations.failed === 0) === true,
        'trivial engine operations failed',
      );

      const verification = await verifyBenchmarkArtifacts(reportPath);

      expectThat(verification.verified, verification.issues.join('; '));
      expectThat(
        verification.rawFilesChecked.length === 1 && verification.datasetRegenerated,
        'raw file or dataset regeneration was not verified',
      );

      return `${report.benchmarks.length} runs, ${report.benchmarks.reduce((n, b) => n + b.samplesMs.length, 0)} samples, raw + report verified`;
    },
  );

  await check(checks, 'the artifact verifier detects tampering (negative control)', async () => {
    const stored = await readBenchmarkReport(reportPath);
    const [run] = stored.benchmarks;

    expectThat(run !== undefined, 'no run to tamper with');

    const tampered = {
      ...stored,
      benchmarks: [
        { ...run, samplesMs: run?.samplesMs.map((sample) => sample * 0.5) },
        ...stored.benchmarks.slice(1),
      ],
    };

    expectThat(validateBenchmarkReport(tampered).length > 0, 'edited samples were not detected');

    const tamperedPath = join(request.outputDirectory, 'selftest-tampered.json');

    await writeFile(tamperedPath, JSON.stringify(tampered));

    const verification = await verifyBenchmarkArtifacts(tamperedPath, { regenerateDataset: false });

    await rm(tamperedPath, { force: true });
    expectThat(!verification.verified, 'tampered report passed verification');

    const raw = JSON.parse(await readFile(rawPath, 'utf8'));
    const rawTamperedReport = {
      ...stored,
      pocResults: stored.pocResults.map((poc) => ({ ...poc, raw_uri: 'missing-raw.json' })),
    };
    const missingPath = join(request.outputDirectory, 'selftest-missing-raw.json');

    await writeFile(missingPath, JSON.stringify(rawTamperedReport));

    const missing = await verifyBenchmarkArtifacts(missingPath, { regenerateDataset: false });

    await rm(missingPath, { force: true });
    expectThat(
      !missing.verified && missing.issues.some((issue) => /raw results unavailable/.test(issue)),
      'missing raw file was not detected',
    );
    expectThat(raw.runs.length === stored.benchmarks.length, 'raw file lost runs');

    return 'edited samples and a missing raw file were both detected';
  });

  return {
    passed: checks.every((entry) => entry.passed),
    seed: request.seed,
    checks,
    artifacts: { report: reportPath, raw: rawPath },
    environmentComplete,
  };
}
