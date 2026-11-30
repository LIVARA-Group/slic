import { isDeepStrictEqual } from 'node:util';
import { isDatasetManifest, validateDatasetManifest } from '../dataset/dataset.js';
import {
  assessEnvironmentManifest,
  isEnvironmentManifest,
  validateEnvironmentManifest,
} from '../environment/environment-manifest.js';
import { assessReportValidity, type BenchmarkReport } from './benchmark-report.js';
import { isBenchmarkResult, validateBenchmarkResult, validatePOCResult } from './validation.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates an untrusted report: structure, manifests, cross-references
 * (reproducibility block; POC results against dataset, seed and environment)
 * and recomputed validity. Returns issues; empty means consistent.
 */
export function validateBenchmarkReport(value: unknown): string[] {
  if (!isRecord(value)) return ['report must be an object'];

  const issues: string[] = [];

  if (value.schemaVersion !== 2) issues.push('report schemaVersion must be 2');

  if (typeof value.id !== 'string' || value.id.length === 0)
    issues.push('report id must be a non-empty string');

  if (typeof value.createdAt !== 'string' || Number.isNaN(Date.parse(value.createdAt)))
    issues.push('report createdAt must be an ISO timestamp');

  if (value.purpose !== 'technical-validation' && value.purpose !== 'harness-selftest')
    issues.push('report purpose is invalid');

  const environmentIssues = validateEnvironmentManifest(value.environment);
  const datasetIssues = validateDatasetManifest(value.dataset);

  issues.push(...environmentIssues, ...datasetIssues);

  if (environmentIssues.length > 0 || datasetIssues.length > 0) return issues;

  const { environment, dataset } = value;

  if (!isEnvironmentManifest(environment) || !isDatasetManifest(dataset)) return issues;

  const assessment = assessEnvironmentManifest(environment);

  if (JSON.stringify(value.environmentAssessment) !== JSON.stringify(assessment)) {
    issues.push('environmentAssessment does not match the environment manifest');
  }

  const reproducibility = isRecord(value.reproducibility) ? value.reproducibility : null;
  const { metadata } = dataset;

  if (
    !reproducibility ||
    reproducibility.datasetId !== metadata.id ||
    reproducibility.datasetFamily !== metadata.family ||
    reproducibility.generatorVersion !== metadata.generatorVersion ||
    reproducibility.seed !== metadata.seed ||
    reproducibility.datasetChecksum !== metadata.checksum ||
    reproducibility.commitSha !== environment.source.commitSha
  ) {
    issues.push('reproducibility does not match the dataset and environment manifests');
  }

  if (!Array.isArray(value.benchmarks)) {
    issues.push('benchmarks must be an array');
  } else {
    for (const [index, benchmark] of value.benchmarks.entries()) {
      issues.push(...validateBenchmarkResult(benchmark, `benchmarks[${index}]`));
    }
  }

  if (!Array.isArray(value.pocResults)) {
    issues.push('pocResults must be an array');
  } else {
    for (const [index, result] of value.pocResults.entries()) {
      issues.push(
        ...validatePOCResult(
          result,
          { datasetId: metadata.id, seed: metadata.seed, environmentId: environment.id },
          `pocResults[${index}]`,
        ),
      );
    }
  }

  if (
    issues.length === 0 &&
    Array.isArray(value.benchmarks) &&
    Array.isArray(value.pocResults) &&
    value.pocResults.length > 0
  ) {
    const pocRuns = value.pocResults.flatMap((result) =>
      isRecord(result) && Array.isArray(result.runs) ? result.runs : [],
    );

    if (!isDeepStrictEqual(value.benchmarks, pocRuns)) {
      issues.push('benchmarks do not match the runs declared in pocResults');
    }
  }

  if (
    issues.length === 0 &&
    (value.purpose === 'technical-validation' || value.purpose === 'harness-selftest')
  ) {
    const expected = assessReportValidity(
      value.purpose,
      assessment,
      Array.isArray(value.benchmarks) ? value.benchmarks.filter(isBenchmarkResult) : [],
    );

    if (JSON.stringify(value.validity) !== JSON.stringify(expected)) {
      issues.push('validity does not match what the report contents imply');
    }
  }

  return issues;
}

/** Type guard: true when `value` passes {@link validateBenchmarkReport}. */
export function isBenchmarkReport(value: unknown): value is BenchmarkReport {
  return validateBenchmarkReport(value).length === 0;
}
