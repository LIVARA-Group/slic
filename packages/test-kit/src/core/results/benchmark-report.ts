import type { BenchmarkResult } from '../benchmark/benchmark-result.js';
import type { DatasetManifest } from '../dataset/dataset.js';
import {
  assessEnvironmentManifest,
  type EnvironmentAssessment,
  type EnvironmentManifest,
} from '../environment/environment-manifest.js';
import type { POCResult } from './poc-result.js';

/**
 * - `technical-validation`: a measurement intended as evidence for a POC.
 * - `harness-selftest`: exercises the harness with a trivial engine; never a technical result.
 */
export type BenchmarkReportPurpose = 'technical-validation' | 'harness-selftest';

/** What a second engineer needs, besides the manifests, to regenerate the inputs. */
export interface ReportReproducibility {
  datasetId: string;
  datasetFamily: DatasetManifest['metadata']['family'];
  generatorVersion: string;
  seed: number;
  datasetChecksum: string;
  commitSha: string | null;
}

export interface ReportValidity {
  /** True only for a technical-validation report with a complete environment and complete runs. */
  usableAsTechnicalResult: boolean;
  reasons: string[];
}

export interface BenchmarkReport {
  schemaVersion: 2;
  id: string;
  createdAt: string;
  purpose: BenchmarkReportPurpose;
  environment: EnvironmentManifest;
  environmentAssessment: EnvironmentAssessment;
  dataset: DatasetManifest;
  reproducibility: ReportReproducibility;
  benchmarks: BenchmarkResult[];
  pocResults: POCResult[];
  validity: ReportValidity;
}

export interface CreateBenchmarkReportOptions {
  id: string;
  environment: EnvironmentManifest;
  dataset: DatasetManifest;
  benchmarks: BenchmarkResult[];
  pocResults?: POCResult[];
  /** Default `technical-validation`. */
  purpose?: BenchmarkReportPurpose;
  now?: () => Date;
}

export function assessReportValidity(
  purpose: BenchmarkReportPurpose,
  assessment: EnvironmentAssessment,
  benchmarks: readonly BenchmarkResult[],
): ReportValidity {
  const reasons: string[] = [];

  if (purpose !== 'technical-validation') {
    reasons.push('harness self-test: exercises the harness with a trivial engine, not a candidate');
  }

  if (!assessment.complete) {
    reasons.push(`environment manifest incomplete: missing ${assessment.missing.join(', ')}`);
  }

  if (benchmarks.length === 0) {
    reasons.push('no benchmark results');
  }

  for (const benchmark of benchmarks) {
    if (benchmark.aborted)
      reasons.push(`${benchmark.name}: aborted before completing its iterations`);

    if (benchmark.duration === null)
      reasons.push(`${benchmark.name}: no successful measured operation`);

    if (benchmark.memoryMeasurement.runtime === 'unavailable') {
      reasons.push(`${benchmark.name}: memory measurement unavailable`);
    }
  }

  return { usableAsTechnicalResult: reasons.length === 0, reasons };
}

export function createBenchmarkReport(options: CreateBenchmarkReportOptions): BenchmarkReport {
  for (const result of options.pocResults ?? []) {
    if (result.dataset_id !== options.dataset.metadata.id) {
      throw new Error(`POC dataset ID does not match report dataset: ${result.dataset_id}`);
    }

    if (result.seed !== options.dataset.metadata.seed) {
      throw new Error(`POC seed does not match report dataset: ${result.seed}`);
    }

    if (result.environment_manifest_id !== options.environment.id) {
      throw new Error(
        `POC environment manifest ID does not match report environment: ${result.environment_manifest_id}`,
      );
    }
  }

  const purpose = options.purpose ?? 'technical-validation';
  const environmentAssessment = assessEnvironmentManifest(options.environment);
  const { metadata } = options.dataset;

  return {
    schemaVersion: 2,
    id: options.id,
    createdAt: (options.now ?? (() => new Date()))().toISOString(),
    purpose,
    environment: options.environment,
    environmentAssessment,
    dataset: options.dataset,
    reproducibility: {
      datasetId: metadata.id,
      datasetFamily: metadata.family,
      generatorVersion: metadata.generatorVersion,
      seed: metadata.seed,
      datasetChecksum: metadata.checksum,
      commitSha: options.environment.source.commitSha,
    },
    benchmarks: options.benchmarks,
    pocResults: options.pocResults ?? [],
    validity: assessReportValidity(purpose, environmentAssessment, options.benchmarks),
  };
}
