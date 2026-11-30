import type { BenchmarkResult } from '../../core/benchmark/benchmark-result.js';
import type { DatasetManifest } from '../../core/dataset/dataset.js';
import { isDatasetManifest, validateDatasetManifest } from '../../core/dataset/dataset.js';
import type { EnvironmentManifest } from '../../core/environment/environment-manifest.js';
import { validateEnvironmentManifest } from '../../core/environment/environment-manifest.js';
import type { POCOperationMix } from '../../core/results/poc-result.js';
import { validateBenchmarkResult } from '../../core/results/validation.js';
import { defined } from '../../core/util/defined.js';
import { readJsonFile, writeJsonFile } from './json-file.js';

/**
 * Raw measurements, stored independently of any summary so that the summary
 * can always be recomputed and audited. Never overwritten.
 */
export interface POCRawResults {
  schemaVersion: 2;
  poc_id: string;
  scenario: string;
  candidate: string;
  dataset: DatasetManifest;
  environment: EnvironmentManifest;
  seed: number;
  operation_mix: POCOperationMix;
  runs: BenchmarkResult[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validatePOCRawResults(value: unknown): string[] {
  if (!isRecord(value)) return ['raw results must be an object'];

  const raw = value;
  const issues: string[] = [];

  if (raw.schemaVersion !== 2) issues.push('raw results schemaVersion must be 2');

  for (const key of ['poc_id', 'scenario', 'candidate'] as const) {
    if (typeof raw[key] !== 'string' || defined(raw[key]).trim().length === 0)
      issues.push(`raw results ${key} must be a non-empty string`);
  }

  issues.push(
    ...validateDatasetManifest(raw.dataset),
    ...validateEnvironmentManifest(raw.environment),
  );

  if (!Array.isArray(raw.runs) || raw.runs.length === 0) {
    issues.push('raw results runs must be a non-empty array');
  } else {
    for (const [index, run] of raw.runs.entries())
      issues.push(...validateBenchmarkResult(run, `runs[${index}]`));
  }

  const { dataset } = raw;

  if (isDatasetManifest(dataset) && raw.seed !== dataset.metadata.seed)
    issues.push('raw results seed does not match the dataset manifest');

  return issues;
}

/** Type guard: true when `value` passes {@link validatePOCRawResults}. */
export function isPOCRawResults(value: unknown): value is POCRawResults {
  return validatePOCRawResults(value).length === 0;
}

export async function writePOCRawResults(
  results: POCRawResults,
  filePath: string,
  options: { overwrite?: boolean } = {},
): Promise<void> {
  const issues = validatePOCRawResults(results);

  if (issues.length > 0) {
    throw new Error(`Refusing to write inconsistent raw results:\n- ${issues.join('\n- ')}`);
  }

  await writeJsonFile(filePath, results, options);
}

export async function readPOCRawResults(filePath: string): Promise<POCRawResults> {
  const value = await readJsonFile(filePath);
  if (!isPOCRawResults(value)) {
    throw new Error(
      `Invalid raw results ${filePath}:\n- ${validatePOCRawResults(value).join('\n- ')}`,
    );
  }

  return value;
}
