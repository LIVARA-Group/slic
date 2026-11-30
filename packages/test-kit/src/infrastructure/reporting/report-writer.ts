import type { BenchmarkReport } from '../../core/results/benchmark-report.js';
import {
  isBenchmarkReport,
  validateBenchmarkReport,
} from '../../core/results/report-validation.js';
import { readJsonFile, type WriteJsonOptions, writeJsonFile } from './json-file.js';

/** Validates, then writes. An existing report is never overwritten unless `overwrite` is set. */
export async function writeBenchmarkReport(
  report: BenchmarkReport,
  filePath: string,
  options: WriteJsonOptions = {},
): Promise<void> {
  const issues = validateBenchmarkReport(report);

  if (issues.length > 0) {
    throw new Error(`Refusing to write an inconsistent report:\n- ${issues.join('\n- ')}`);
  }

  await writeJsonFile(filePath, report, options);
}

/** Reads and validates a report; throws with every issue when it is not consistent. */
export async function readBenchmarkReport(filePath: string): Promise<BenchmarkReport> {
  const value = await readJsonFile(filePath);
  if (!isBenchmarkReport(value)) {
    throw new Error(
      `Invalid benchmark report ${filePath}:\n- ${validateBenchmarkReport(value).join('\n- ')}`,
    );
  }

  return value;
}
