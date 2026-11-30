import { dirname, isAbsolute, resolve } from 'node:path';
import {
  isBenchmarkReport,
  validateBenchmarkReport,
} from '../../core/results/report-validation.js';
import { readJsonFile } from '../../infrastructure/reporting/json-file.js';
import {
  isPOCRawResults,
  validatePOCRawResults,
} from '../../infrastructure/reporting/poc-raw-writer.js';
import { verifyDataset } from '../dataset/verify-dataset.js';

export interface ArtifactVerification {
  /** True when the report is internally consistent, agrees with its raw files and (optionally) its dataset regenerates. */
  verified: boolean;
  reportId: string | null;
  usableAsTechnicalResult: boolean;
  rawFilesChecked: string[];
  datasetRegenerated: boolean;
  issues: string[];
}

export interface VerifyArtifactsOptions {
  /** Regenerate the dataset from its manifest and compare checksums. Default true. */
  regenerateDataset?: boolean;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Audits a stored report: schema and cross-reference consistency, recomputed
 * statistics, agreement with the independently stored raw measurements, and
 * reproducibility of the dataset. Never throws for bad artifacts; it reports.
 */
export async function verifyBenchmarkArtifacts(
  reportPath: string,
  options: VerifyArtifactsOptions = {},
): Promise<ArtifactVerification> {
  const result: ArtifactVerification = {
    verified: false,
    reportId: null,
    usableAsTechnicalResult: false,
    rawFilesChecked: [],
    datasetRegenerated: false,
    issues: [],
  };

  let value: unknown;

  try {
    value = await readJsonFile(reportPath);
  } catch (error) {
    result.issues.push(
      `cannot read report: ${error instanceof Error ? error.message : String(error)}`,
    );

    return result;
  }

  if (!isBenchmarkReport(value)) {
    result.issues.push(...validateBenchmarkReport(value));

    return result;
  }

  const report = value;

  result.reportId = report.id;
  result.usableAsTechnicalResult = report.validity.usableAsTechnicalResult;

  for (const [index, poc] of report.pocResults.entries()) {
    const label = `pocResults[${index}]`;
    const rawPath = isAbsolute(poc.raw_uri)
      ? poc.raw_uri
      : resolve(dirname(reportPath), poc.raw_uri);
    let raw: unknown;

    try {
      raw = await readJsonFile(rawPath);
    } catch (error) {
      result.issues.push(
        `${label}: raw results unavailable at ${poc.raw_uri}: ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }

    result.rawFilesChecked.push(rawPath);

    if (!isPOCRawResults(raw)) {
      result.issues.push(
        ...validatePOCRawResults(raw).map((issue) => `${label}: raw file: ${issue}`),
      );
      continue;
    }

    const rawResults = raw;
    const checks: Array<[string, boolean]> = [
      ['poc_id', rawResults.poc_id === poc.poc_id],
      ['scenario', rawResults.scenario === poc.scenario],
      ['candidate', rawResults.candidate === poc.candidate],
      ['seed', rawResults.seed === poc.seed],
      ['operation_mix', same(rawResults.operation_mix, poc.operation_mix)],
      ['dataset manifest', same(rawResults.dataset, report.dataset)],
      ['environment manifest', same(rawResults.environment, report.environment)],
      ['runs', same(rawResults.runs, poc.runs)],
    ];

    for (const [name, ok] of checks) {
      if (!ok) result.issues.push(`${label}: raw file ${name} differs from the report`);
    }
  }

  if (options.regenerateDataset ?? true) {
    const verification = verifyDataset(report.dataset);

    result.datasetRegenerated = verification.verified;
    result.issues.push(...verification.reasons.map((reason) => `dataset: ${reason}`));
  }

  result.verified = result.issues.length === 0;

  return result;
}
