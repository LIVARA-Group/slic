import type { BenchmarkResult } from '../../core/benchmark/benchmark-result.js';
import type { EnvironmentManifest } from '../../core/environment/environment-manifest.js';
import {
  type BenchmarkReport,
  type BenchmarkReportPurpose,
  createBenchmarkReport,
} from '../../core/results/benchmark-report.js';
import {
  type BenchmarkOperation,
  type BenchmarkOptions,
  runBenchmark,
} from '../../infrastructure/benchmark/benchmark-runner.js';
import { collectEnvironmentManifest } from '../../infrastructure/environment/manifest-collector.js';
import { assertArtifactPathsFree } from '../../infrastructure/reporting/json-file.js';
import { writeBenchmarkReport } from '../../infrastructure/reporting/report-writer.js';
import {
  type DatasetRequest,
  type PreparedDataset,
  prepareAnyDataset,
} from '../dataset/prepare-dataset.js';

export type { BenchmarkOperation };

export interface RunBenchmarkWorkflowRequest {
  reportId: string;
  outputPath: string;
  dataset: DatasetRequest;
  benchmark: BenchmarkOptions;
  operation: BenchmarkOperation;
  /** Default `technical-validation`. */
  purpose?: BenchmarkReportPurpose;
}

export interface BenchmarkWorkflowDependencies {
  collectEnvironment: () => EnvironmentManifest;
  assertOutputsFree: (paths: readonly string[]) => Promise<void>;
  prepareDataset: (request: DatasetRequest) => PreparedDataset;
  runBenchmark: (
    operation: BenchmarkOperation,
    options: BenchmarkOptions,
  ) => Promise<BenchmarkResult>;
  createReport: typeof createBenchmarkReport;
  writeReport: (report: BenchmarkReport, filePath: string) => Promise<void>;
}

const defaultDependencies: BenchmarkWorkflowDependencies = {
  collectEnvironment: collectEnvironmentManifest,
  assertOutputsFree: assertArtifactPathsFree,
  prepareDataset: prepareAnyDataset,
  runBenchmark,
  createReport: createBenchmarkReport,
  writeReport: writeBenchmarkReport,
};

/** Prepares a dataset, runs one benchmark and writes a report. Never overwrites an existing report. */
export async function runBenchmarkWorkflow(
  request: RunBenchmarkWorkflowRequest,
  dependencies: BenchmarkWorkflowDependencies = defaultDependencies,
): Promise<BenchmarkReport> {
  await dependencies.assertOutputsFree([request.outputPath]);

  const environment = dependencies.collectEnvironment();
  const dataset = dependencies.prepareDataset(request.dataset);
  const benchmark = await dependencies.runBenchmark(request.operation, request.benchmark);

  const report = dependencies.createReport({
    id: request.reportId,
    environment,
    dataset: dataset.manifest,
    benchmarks: [benchmark],
    ...(request.purpose ? { purpose: request.purpose } : {}),
  });

  await dependencies.writeReport(report, request.outputPath);

  return report;
}
