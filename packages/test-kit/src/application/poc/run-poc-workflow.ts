import { posix, relative, sep } from 'node:path';
import type { BenchmarkResult } from '../../core/benchmark/benchmark-result.js';
import type { GeneratedDataset } from '../../core/dataset/dataset.js';
import type { EnvironmentManifest } from '../../core/environment/environment-manifest.js';
import {
  type BenchmarkReport,
  type BenchmarkReportPurpose,
  createBenchmarkReport,
} from '../../core/results/benchmark-report.js';
import type { POCOperationMix, POCResult } from '../../core/results/poc-result.js';
import { createPOCResult } from '../../core/results/poc-result.js';
import {
  type BenchmarkOperation,
  type BenchmarkOptions,
  runBenchmark as runBenchmarkDefault,
} from '../../infrastructure/benchmark/benchmark-runner.js';
import { collectEnvironmentManifest } from '../../infrastructure/environment/manifest-collector.js';
import { assertArtifactPathsFree } from '../../infrastructure/reporting/json-file.js';
import {
  type POCRawResults,
  writePOCRawResults,
} from '../../infrastructure/reporting/poc-raw-writer.js';
import { writeBenchmarkReport } from '../../infrastructure/reporting/report-writer.js';

export type PocOperation = BenchmarkOperation;

export interface PocBenchmarkRun {
  benchmark: BenchmarkOptions;
  operation: PocOperation;
}

export interface RunPocWorkflowRequest {
  reportId: string;
  pocId: string;
  scenario: string;
  candidate: string;
  dataset: GeneratedDataset<unknown>;
  operationMix: POCOperationMix;
  runs: PocBenchmarkRun[];
  rawOutputPath: string;
  reportOutputPath: string;
  /** Default `technical-validation`. */
  purpose?: BenchmarkReportPurpose;
}

export interface PocWorkflowDependencies {
  collectEnvironment: () => EnvironmentManifest;
  assertOutputsFree: (paths: readonly string[]) => Promise<void>;
  runBenchmark: (operation: PocOperation, options: BenchmarkOptions) => Promise<BenchmarkResult>;
  createPocResult: typeof createPOCResult;
  writeRawResults: (results: POCRawResults, filePath: string) => Promise<void>;
  createReport: typeof createBenchmarkReport;
  writeReport: typeof writeBenchmarkReport;
}

export const defaultPocWorkflowDependencies: PocWorkflowDependencies = {
  collectEnvironment: collectEnvironmentManifest,
  assertOutputsFree: assertArtifactPathsFree,
  runBenchmark: runBenchmarkDefault,
  createPocResult: createPOCResult,
  writeRawResults: writePOCRawResults,
  createReport: createBenchmarkReport,
  writeReport: writeBenchmarkReport,
};

/** Path of the raw file as stored in the report: relative to the report's directory, with forward slashes. */
export function rawUriFor(reportOutputPath: string, rawOutputPath: string): string {
  const reportDirectory =
    reportOutputPath.slice(0, Math.max(0, reportOutputPath.lastIndexOf(sep))) || '.';

  return relative(reportDirectory, rawOutputPath).split(sep).join(posix.sep);
}

/**
 * Runs every benchmark of a scenario, stores the raw measurements first and
 * independently, then writes the summary report that references them.
 * Existing artifacts are never overwritten; a clash is detected before any
 * benchmark runs.
 */
export async function runPocWorkflow(
  request: RunPocWorkflowRequest,
  dependencies: PocWorkflowDependencies = defaultPocWorkflowDependencies,
): Promise<BenchmarkReport> {
  if (request.runs.length === 0) {
    throw new Error('POC workflow must contain at least one benchmark run');
  }

  await dependencies.assertOutputsFree([request.rawOutputPath, request.reportOutputPath]);

  const environment = dependencies.collectEnvironment();
  const dataset = request.dataset.manifest;

  const benchmarkResults: BenchmarkResult[] = [];

  for (const run of request.runs) {
    benchmarkResults.push(await dependencies.runBenchmark(run.operation, run.benchmark));
  }

  const rawResults: POCRawResults = {
    schemaVersion: 2,
    poc_id: request.pocId,
    scenario: request.scenario,
    candidate: request.candidate,
    dataset,
    environment,
    seed: dataset.metadata.seed,
    operation_mix: request.operationMix,
    runs: benchmarkResults,
  };

  await dependencies.writeRawResults(rawResults, request.rawOutputPath);

  const pocResult: POCResult = dependencies.createPocResult({
    poc_id: request.pocId,
    scenario: request.scenario,
    candidate: request.candidate,
    dataset_id: dataset.metadata.id,
    seed: dataset.metadata.seed,
    environment_manifest_id: environment.id,
    runs: benchmarkResults,
    raw_uri: rawUriFor(request.reportOutputPath, request.rawOutputPath),
    operation_mix: request.operationMix,
  });

  const report = dependencies.createReport({
    id: request.reportId,
    environment,
    dataset,
    benchmarks: benchmarkResults,
    pocResults: [pocResult],
    ...(request.purpose ? { purpose: request.purpose } : {}),
  });

  await dependencies.writeReport(report, request.reportOutputPath);

  return report;
}
