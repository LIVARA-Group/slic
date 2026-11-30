import { describe, expect, it } from 'vitest';
import {
  assessEnvironmentManifest,
  validateEnvironmentManifest,
} from '../../core/environment/environment-manifest.js';
import { collectEnvironmentManifest, type EnvironmentProbes } from './manifest-collector.js';

const SHA = 'a'.repeat(40);

/** Fully specified fake host: nothing here depends on the machine running the tests. */
function probes(overrides: Partial<EnvironmentProbes> = {}): Partial<EnvironmentProbes> {
  return {
    platform: () => 'linux',
    release: () => '6.1.0-test',
    arch: () => 'x64',
    cpus: () => [{ model: 'Test CPU 3000' }, { model: 'Test CPU 3000' }],
    totalmem: () => 8 * 1024 ** 3,
    freeSpaceBytes: () => 100 * 1024 ** 3,
    run: (_command, args) => (args[0] === 'rev-parse' ? SHA : ''),
    env: {},
    execArgv: ['--max-old-space-size=4096'],
    nodeVersion: 'v99.0.0',
    newId: () => 'env-1',
    now: () => new Date('2026-11-15T10:00:00.000Z'),
    ...overrides,
  };
}

describe('collectEnvironmentManifest', () => {
  it('captures the documented host, runtime and source facts from the probes', () => {
    const manifest = collectEnvironmentManifest({
      storagePath: '/data',
      declared: {
        storageType: 'nvme',
        powerMode: 'plugged-in',
        packageManager: { name: 'pnpm', version: '12.21.0' },
      },
      probes: probes(),
    });

    expect(manifest).toEqual({
      schemaVersion: 2,
      id: 'env-1',
      capturedAt: '2026-11-15T10:00:00.000Z',
      executionContext: 'host',
      host: {
        os: { name: 'linux', version: '6.1.0-test', architecture: 'x64' },
        cpu: { model: 'Test CPU 3000', logicalCores: 2 },
        memory: { totalBytes: 8 * 1024 ** 3 },
        storage: { type: 'nvme', freeSpaceBytes: 100 * 1024 ** 3, path: '/data' },
      },
      runtime: { name: 'node', version: 'v99.0.0', flags: ['--max-old-space-size=4096'] },
      browser: null,
      execution: { powerMode: 'plugged-in' },
      source: {
        commitSha: SHA,
        workingTreeDirty: false,
        packageManager: { name: 'pnpm', version: '12.21.0' },
      },
      declaredFields: ['execution.powerMode', 'host.storage.type', 'source.packageManager'],
    });
    expect(assessEnvironmentManifest(manifest)).toEqual({ complete: true, missing: [] });
    expect(validateEnvironmentManifest(manifest)).toEqual([]);
  });

  it('never invents values: undetectable facts are null and make the manifest incomplete', () => {
    const manifest = collectEnvironmentManifest({
      probes: probes({
        cpus: () => [],
        totalmem: () => 0,
        freeSpaceBytes: () => {
          throw new Error('statfs unsupported');
        },
        run: () => {
          throw new Error('git not installed');
        },
      }),
    });

    expect(manifest.host.cpu).toEqual({ model: null, logicalCores: null });
    expect(manifest.host.memory.totalBytes).toBeNull();
    expect(manifest.host.storage).toEqual({ type: null, freeSpaceBytes: null, path: null });
    expect(manifest.execution.powerMode).toBeNull();
    expect(manifest.source).toEqual({
      commitSha: null,
      workingTreeDirty: null,
      packageManager: null,
    });
    expect(manifest.declaredFields).toEqual([]);
    expect(assessEnvironmentManifest(manifest).missing).toEqual([
      'host.cpu.model',
      'host.cpu.logicalCores',
      'host.memory.totalBytes',
      'host.storage.type',
      'host.storage.freeSpaceBytes',
      'execution.powerMode',
      'source.commitSha',
      'source.packageManager',
    ]);
    expect(JSON.stringify(manifest).toLowerCase()).not.toContain('unknown');
    expect(validateEnvironmentManifest(manifest)).toEqual([]);
  });

  it('treats the placeholder CPU model "unknown" as missing instead of recording it', () => {
    const manifest = collectEnvironmentManifest({
      probes: probes({ cpus: () => [{ model: 'unknown' }] }),
    });

    expect(manifest.host.cpu.model).toBeNull();
    expect(manifest.host.cpu.logicalCores).toBe(1);
  });

  it('detects the package manager from how the process was started, but never from mere installation', () => {
    const viaPnpm = collectEnvironmentManifest({
      probes: probes({ env: { npm_config_user_agent: 'pnpm/12.21.0 npm/? node/v99 linux x64' } }),
    });
    const direct = collectEnvironmentManifest({ probes: probes({ env: {} }) });

    expect(viaPnpm.source.packageManager).toEqual({ name: 'pnpm', version: '12.21.0' });
    expect(direct.source.packageManager).toBeNull();
  });

  it('reads storage type and power mode declarations from the environment and marks them declared', () => {
    const manifest = collectEnvironmentManifest({
      probes: probes({ env: { SLIC_STORAGE_TYPE: 'ssd', SLIC_POWER_MODE: 'battery' } }),
    });

    expect(manifest.host.storage.type).toBe('ssd');
    expect(manifest.execution.powerMode).toBe('battery');
    expect(manifest.declaredFields).toEqual(['execution.powerMode', 'host.storage.type']);
  });

  it('prefers explicit declarations over the environment and ignores blank ones', () => {
    const explicit = collectEnvironmentManifest({
      declared: { storageType: 'hdd' },
      probes: probes({ env: { SLIC_STORAGE_TYPE: 'ssd' } }),
    });
    const blank = collectEnvironmentManifest({
      declared: { storageType: '   ' },
      probes: probes(),
    });

    expect(explicit.host.storage.type).toBe('hdd');
    expect(blank.host.storage.type).toBeNull();
  });

  describe('commit SHA', () => {
    it('uses an externally supplied SHA without consulting git, leaving dirtiness unknown', () => {
      const manifest = collectEnvironmentManifest({
        probes: probes({
          env: { GITHUB_SHA: 'B'.repeat(40) },
          run: () => {
            throw new Error('must not be called');
          },
        }),
      });

      expect(manifest.source.commitSha).toBe('b'.repeat(40));
      expect(manifest.source.workingTreeDirty).toBeNull();
    });

    it('flags a dirty working tree', () => {
      const manifest = collectEnvironmentManifest({
        probes: probes({ run: (_c, args) => (args[0] === 'rev-parse' ? SHA : ' M file.ts') }),
      });

      expect(manifest.source.workingTreeDirty).toBe(true);
    });

    it('rejects malformed SHAs instead of recording them', () => {
      expect(
        collectEnvironmentManifest({
          probes: probes({ env: { SLIC_COMMIT_SHA: 'not-a-sha' }, run: () => 'also-not-a-sha' }),
        }).source.commitSha,
      ).toBeNull();
    });
  });

  it('runs against the real host without throwing and reports honestly', () => {
    const manifest = collectEnvironmentManifest();

    expect(validateEnvironmentManifest(manifest)).toEqual([]);
    expect(manifest.runtime.name).toBe('node');
    expect(manifest.runtime.version).toBe(process.version);
    // Storage type and power mode cannot be detected: they are present only if the executor declared them.
    expect(manifest.host.storage.type).toBe(process.env.SLIC_STORAGE_TYPE?.trim() || null);

    expect(manifest.execution.powerMode).toBe(process.env.SLIC_POWER_MODE?.trim() || null);
  });
});

describe('environment assessment and validation', () => {
  const complete = collectEnvironmentManifest({
    declared: {
      storageType: 'nvme',
      powerMode: 'plugged-in',
      packageManager: { name: 'pnpm', version: '12' },
    },
    probes: probes(),
  });

  it('requires browser name and version for browser runs', () => {
    const browserRun = { ...complete, executionContext: 'browser' as const, browser: null };

    expect(assessEnvironmentManifest(browserRun).missing).toEqual([
      'browser.name',
      'browser.version',
    ]);
    expect(validateEnvironmentManifest(browserRun).join()).toMatch(/requires a browser entry/);
    expect(
      assessEnvironmentManifest({
        ...browserRun,
        browser: { name: 'chromium', version: '130.0', flags: [] },
      }).complete,
    ).toBe(true);
  });

  it('does not accept empty strings or non-finite numbers as present', () => {
    const blank = {
      ...complete,
      host: { ...complete.host, cpu: { model: '  ', logicalCores: Number.NaN } },
    };

    expect(assessEnvironmentManifest(blank).missing).toEqual([
      'host.cpu.model',
      'host.cpu.logicalCores',
    ]);
  });

  it.each([
    ['not an object', 'x', /must be an object/],
    ['wrong schema version', { ...complete, schemaVersion: 1 }, /schemaVersion/],
    ['bad timestamp', { ...complete, capturedAt: 'yesterday' }, /capturedAt/],
    ['bad context', { ...complete, executionContext: 'cloud' }, /executionContext/],
    ['missing os', { ...complete, host: { ...complete.host, os: { name: '' } } }, /host\.os/],
    [
      'fractional cores',
      { ...complete, host: { ...complete.host, cpu: { model: 'x', logicalCores: 1.5 } } },
      /host\.cpu/,
    ],
    [
      'empty-string storage type',
      { ...complete, host: { ...complete.host, storage: { ...complete.host.storage, type: '' } } },
      /host\.storage/,
    ],
    [
      'malformed package manager',
      { ...complete, source: { ...complete.source, packageManager: { name: 'pnpm' } } },
      /packageManager/,
    ],
    ['non-array declared fields', { ...complete, declaredFields: 'x' }, /declaredFields/],
  ])('validation rejects %s', (_name, manifest, pattern) => {
    expect(validateEnvironmentManifest(manifest).join('\n')).toMatch(pattern);
  });
});
