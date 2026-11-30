import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { statfsSync } from 'node:fs';
import os from 'node:os';
import {
  buildEnvironmentManifest,
  type EnvironmentFacts,
  type EnvironmentManifest,
} from '../../core/environment/environment-manifest.js';

/** Values only the executor can state; they are recorded as declared, not detected. */
export interface EnvironmentDeclarations {
  /** For example `nvme`, `ssd`, `hdd`. Free text: the documentation fixes no vocabulary. */
  storageType?: string;
  /** For example `plugged-in-performance`, `battery-saver`. Free text. */
  powerMode?: string;
  packageManager?: { name: string; version: string };
}

/** Side-effect seams, replaceable in tests. */
export interface EnvironmentProbes {
  platform(): string;
  release(): string;
  arch(): string;
  cpus(): Array<{ model: string }>;
  totalmem(): number;
  /** Free bytes available to unprivileged users at `path`; throws when unavailable. */
  freeSpaceBytes(path: string): number;
  /** Runs a command and returns trimmed stdout; throws on failure. */
  run(command: string, args: readonly string[]): string;
  env: NodeJS.ProcessEnv;
  execArgv: readonly string[];
  nodeVersion: string;
  newId(): string;
  now(): Date;
}

export interface CollectEnvironmentOptions {
  /** Directory whose volume is measured and recorded as the benchmark's storage location. Default: current directory. */
  storagePath?: string;
  declared?: EnvironmentDeclarations;
  probes?: Partial<EnvironmentProbes>;
}

const defaultProbes: EnvironmentProbes = {
  platform: () => os.platform(),
  release: () => os.release(),
  arch: () => os.arch(),
  cpus: () => os.cpus(),
  totalmem: () => os.totalmem(),
  freeSpaceBytes: (path) => {
    const stats = statfsSync(path);

    return stats.bavail * stats.bsize;
  },
  run: (command, args) =>
    execFileSync(command, [...args], {
      encoding: 'utf8',
      timeout: 5_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim(),
  env: process.env,
  execArgv: process.execArgv,
  nodeVersion: process.version,
  newId: () => randomUUID(),
  now: () => new Date(),
};

function text(value: string | undefined): string | null {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

function packageManagerFromUserAgent(
  userAgent: string | undefined,
): { name: string; version: string } | null {
  const match = userAgent?.match(/^(pnpm|npm|yarn|bun)\/(\S+)/);

  return match?.[1] && match[2] ? { name: match[1], version: match[2] } : null;
}

function validatedSha(value: string | null): string | null {
  return value && /^[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : null;
}

/**
 * Collects the environment of the Node.js host. Whatever cannot be observed is
 * `null`, never a placeholder. Storage type and power mode cannot be detected
 * portably: they must be declared by the executor (doc 05 §4.4).
 */
export function collectEnvironmentManifest(
  options: CollectEnvironmentOptions = {},
): EnvironmentManifest {
  const probes: EnvironmentProbes = { ...defaultProbes, ...options.probes };
  const declared = options.declared ?? {};
  const declaredFields: string[] = [];
  const storagePath = options.storagePath ?? process.cwd();

  const cpus = probes.cpus();
  const cpuModel = text(cpus[0]?.model);
  const normalisedModel = cpuModel && cpuModel.toLowerCase() !== 'unknown' ? cpuModel : null;

  let freeSpaceBytes: number | null = null;

  try {
    const free = probes.freeSpaceBytes(storagePath);

    freeSpaceBytes = Number.isFinite(free) && free >= 0 ? free : null;
  } catch {
    freeSpaceBytes = null;
  }

  const declare = <T>(path: string, declaredValue: T | undefined, fallback: T | null): T | null => {
    if (declaredValue !== undefined) {
      declaredFields.push(path);

      return declaredValue;
    }

    return fallback;
  };

  const storageType = declare(
    'host.storage.type',
    text(declared.storageType) ?? undefined,
    text(probes.env.SLIC_STORAGE_TYPE),
  );
  const powerMode = declare(
    'execution.powerMode',
    text(declared.powerMode) ?? undefined,
    text(probes.env.SLIC_POWER_MODE),
  );

  if (!declaredFields.includes('host.storage.type') && storageType !== null)
    declaredFields.push('host.storage.type');

  if (!declaredFields.includes('execution.powerMode') && powerMode !== null)
    declaredFields.push('execution.powerMode');

  const packageManager =
    declare('source.packageManager', declared.packageManager, null) ??
    packageManagerFromUserAgent(probes.env.npm_config_user_agent);

  let commitSha = validatedSha(text(probes.env.SLIC_COMMIT_SHA) ?? text(probes.env.GITHUB_SHA));
  let workingTreeDirty: boolean | null = null;

  if (commitSha === null) {
    try {
      commitSha = validatedSha(probes.run('git', ['rev-parse', 'HEAD']));
      workingTreeDirty =
        commitSha === null ? null : probes.run('git', ['status', '--porcelain']).length > 0;
    } catch {
      commitSha = null;
      workingTreeDirty = null;
    }
  }

  const facts: EnvironmentFacts = {
    executionContext: 'host',
    host: {
      os: { name: probes.platform(), version: probes.release(), architecture: probes.arch() },
      cpu: { model: normalisedModel, logicalCores: cpus.length > 0 ? cpus.length : null },
      memory: { totalBytes: probes.totalmem() > 0 ? probes.totalmem() : null },
      storage: {
        type: storageType,
        freeSpaceBytes,
        path: freeSpaceBytes === null ? null : storagePath,
      },
    },
    runtime: { name: 'node', version: probes.nodeVersion, flags: [...probes.execArgv] },
    browser: null,
    execution: { powerMode },
    source: { commitSha, workingTreeDirty, packageManager },
    declaredFields: [...new Set(declaredFields)].sort(),
  };

  return buildEnvironmentManifest(facts, {
    id: probes.newId(),
    capturedAt: probes.now().toISOString(),
  });
}
