/**
 * Execution environment of a benchmark (05_Technical_Validation_and_POCs §4.4).
 *
 * Every value that could not be measured is `null`; placeholders such as
 * "unknown" are never used. Values the executor declared instead of the
 * collector detecting (storage type, power mode, ...) are listed in
 * `declaredFields`, so a reader can tell observation from assertion.
 */
export interface EnvironmentManifest {
  schemaVersion: 2;
  id: string;
  capturedAt: string;
  /** Where the benchmarked code runs. A browser run needs a `browser` entry. */
  executionContext: 'host' | 'browser';

  host: {
    os: { name: string; version: string; architecture: string };
    cpu: { model: string | null; logicalCores: number | null };
    memory: { totalBytes: number | null };
    storage: { type: string | null; freeSpaceBytes: number | null; path: string | null };
  };

  runtime: { name: string; version: string; flags: string[] };

  browser: { name: string; version: string; flags: string[] } | null;

  execution: { powerMode: string | null };

  source: {
    commitSha: string | null;
    /** null when it could not be determined (not a git checkout, or SHA supplied externally). */
    workingTreeDirty: boolean | null;
    packageManager: { name: string; version: string } | null;
  };

  /** Dotted paths of fields provided by the executor rather than detected. */
  declaredFields: string[];
}

/** Everything a collector or adapter must supply to build a manifest. */
export type EnvironmentFacts = Omit<EnvironmentManifest, 'schemaVersion' | 'id' | 'capturedAt'>;

export interface EnvironmentIdentity {
  id: string;
  capturedAt: string;
}

export function buildEnvironmentManifest(
  facts: EnvironmentFacts,
  identity: EnvironmentIdentity,
): EnvironmentManifest {
  return { schemaVersion: 2, ...identity, ...facts };
}

export interface EnvironmentAssessment {
  /** True when every field required for a valid technical result is present. */
  complete: boolean;
  /** Dotted paths of required fields that are missing. */
  missing: string[];
}

function present(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;

  if (typeof value === 'number') return Number.isFinite(value) && value >= 0;

  return value !== null && value !== undefined;
}

/**
 * "No result is valid without the manifest" (doc 05 §4.4): a benchmark counts
 * as a technical result only when the documented fields are all present.
 * Browser name and version are required for browser runs.
 */
export function assessEnvironmentManifest(manifest: EnvironmentManifest): EnvironmentAssessment {
  const required: Array<[string, unknown]> = [
    ['host.os.name', manifest.host.os.name],
    ['host.os.version', manifest.host.os.version],
    ['host.cpu.model', manifest.host.cpu.model],
    ['host.cpu.logicalCores', manifest.host.cpu.logicalCores],
    ['host.memory.totalBytes', manifest.host.memory.totalBytes],
    ['host.storage.type', manifest.host.storage.type],
    ['host.storage.freeSpaceBytes', manifest.host.storage.freeSpaceBytes],
    ['runtime.name', manifest.runtime.name],
    ['runtime.version', manifest.runtime.version],
    ['execution.powerMode', manifest.execution.powerMode],
    ['source.commitSha', manifest.source.commitSha],
    ['source.packageManager', manifest.source.packageManager],
  ];

  if (manifest.executionContext === 'browser') {
    required.push(
      ['browser.name', manifest.browser?.name],
      ['browser.version', manifest.browser?.version],
    );
  }

  const missing = required.filter(([, value]) => !present(value)).map(([path]) => path);

  return { complete: missing.length === 0, missing };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): boolean {
  return value === null || (typeof value === 'string' && value.trim().length > 0);
}

function nullableCount(value: unknown): boolean {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
}

/** Structural validation of an untrusted manifest. Returns issues; empty means well-formed. */
export function validateEnvironmentManifest(value: unknown): string[] {
  if (!isRecord(value)) return ['environment manifest must be an object'];

  const issues: string[] = [];
  const host = isRecord(value.host) ? value.host : null;
  const os = host && isRecord(host.os) ? host.os : null;
  const cpu = host && isRecord(host.cpu) ? host.cpu : null;
  const memory = host && isRecord(host.memory) ? host.memory : null;
  const storage = host && isRecord(host.storage) ? host.storage : null;
  const runtime = isRecord(value.runtime) ? value.runtime : null;
  const execution = isRecord(value.execution) ? value.execution : null;
  const source = isRecord(value.source) ? value.source : null;

  if (value.schemaVersion !== 2) issues.push('environment schemaVersion must be 2');

  if (typeof value.id !== 'string' || value.id.length === 0)
    issues.push('environment id must be a non-empty string');

  if (typeof value.capturedAt !== 'string' || Number.isNaN(Date.parse(value.capturedAt))) {
    issues.push('environment capturedAt must be an ISO timestamp');
  }

  if (value.executionContext !== 'host' && value.executionContext !== 'browser') {
    issues.push('environment executionContext must be "host" or "browser"');
  }

  if (
    !os ||
    ![os.name, os.version, os.architecture].every(
      (item) => typeof item === 'string' && item.length > 0,
    )
  ) {
    issues.push('environment host.os must have name, version and architecture');
  }

  if (!cpu || !nullableString(cpu.model) || !nullableCount(cpu.logicalCores)) {
    issues.push('environment host.cpu.model/logicalCores must be a value or null');
  }

  if (!memory || !nullableCount(memory.totalBytes)) {
    issues.push('environment host.memory.totalBytes must be a value or null');
  }

  if (
    !storage ||
    !nullableString(storage.type) ||
    !nullableCount(storage.freeSpaceBytes) ||
    !nullableString(storage.path)
  ) {
    issues.push('environment host.storage fields must be a value or null');
  }

  if (
    !runtime ||
    typeof runtime.name !== 'string' ||
    typeof runtime.version !== 'string' ||
    !Array.isArray(runtime.flags)
  ) {
    issues.push('environment runtime must have name, version and flags');
  }

  if (value.browser !== null) {
    const browser = isRecord(value.browser) ? value.browser : null;

    if (
      !browser ||
      typeof browser.name !== 'string' ||
      typeof browser.version !== 'string' ||
      !Array.isArray(browser.flags)
    ) {
      issues.push('environment browser must be null or have name, version and flags');
    }
  }

  if (!execution || !nullableString(execution.powerMode)) {
    issues.push('environment execution.powerMode must be a value or null');
  }

  if (
    !source ||
    !nullableString(source.commitSha) ||
    (source.workingTreeDirty !== null && typeof source.workingTreeDirty !== 'boolean')
  ) {
    issues.push('environment source.commitSha/workingTreeDirty are malformed');
  } else if (source.packageManager !== null) {
    const manager = isRecord(source.packageManager) ? source.packageManager : null;

    if (!manager || typeof manager.name !== 'string' || typeof manager.version !== 'string') {
      issues.push('environment source.packageManager must be null or have name and version');
    }
  }

  if (
    !Array.isArray(value.declaredFields) ||
    value.declaredFields.some((item) => typeof item !== 'string')
  ) {
    issues.push('environment declaredFields must be an array of strings');
  }

  if (value.executionContext === 'browser' && value.browser === null) {
    issues.push('a browser execution context requires a browser entry');
  }

  return issues;
}

/** Type guard: true when `value` passes {@link validateEnvironmentManifest}. */
export function isEnvironmentManifest(value: unknown): value is EnvironmentManifest {
  return validateEnvironmentManifest(value).length === 0;
}
