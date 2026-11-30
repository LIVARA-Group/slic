import { appendFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdapterRegistry, type PocAdapter } from '../application/registry/adapter-registry.js';
import { acknowledgeTransactionDurably } from '../infrastructure/filesystem/ack-ledger-store.js';
import { completeEnvironment, incompleteEnvironment } from '../testing/fixtures.js';
import { type CliDependencies, EXIT, HELP, runCli } from './run.js';

/** Parsed JSON output is deliberately untyped. */
type ParsedJson = ReturnType<typeof JSON.parse>;

interface Captured {
  code: number;
  stdout: string;
  stderr: string;
  json: ParsedJson;
}

describe('runCli', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-cli-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  /** A deterministic, honest-to-goodness trivial adapter. It is test code, not a WP-010 deliverable. */
  function adapter(overrides: Partial<PocAdapter> = {}): PocAdapter {
    return {
      pocId: 'POC-01',
      candidate: 'test-engine',
      description: 'adapter used only by CLI tests',
      datasetFamilies: ['DS-P'],
      optionNames: ['vfs'],
      prepare: ({ dataset, options }) => {
        const notes = dataset.manifest.recordCounts.notes ?? 0;

        return {
          scenario: `scenario-${options.vfs ?? 'default'}`,
          operationMix: { read: 0.9, write: 0.1 },
          runs: [
            {
              benchmark: { name: 'read-notes', warmupIterations: 1, iterations: 12 },
              operation: () => {
                if (notes < 1) throw new Error('empty dataset');
              },
            },
          ],
        };
      },
      ...overrides,
    };
  }

  function dependencies(
    adapters: PocAdapter[] = [],
    environment = completeEnvironment(),
  ): CliDependencies {
    const registry = new AdapterRegistry();

    for (const entry of adapters) registry.register(entry);

    return { registry, collectEnvironment: () => environment };
  }

  async function cli(args: string[], deps: CliDependencies = dependencies()): Promise<Captured> {
    let stdout = '';
    let stderr = '';
    const code = await runCli(
      args,
      { stdout: { write: (t) => (stdout += t) }, stderr: { write: (t) => (stderr += t) } },
      deps,
    );

    return {
      code,
      stdout,
      stderr,
      json: stdout.trim().startsWith('{') ? JSON.parse(stdout) : undefined,
    };
  }

  describe('help and usage errors', () => {
    it('prints usable help, with commands and exit codes, and exits 0', async () => {
      for (const args of [[], ['--help'], ['-h']]) {
        const result = await cli(args);

        expect(result.code).toBe(EXIT.OK);
        expect(result.stdout).toBe(`${HELP.trim()}\n`);
      }

      expect(HELP).toMatch(/dataset generate[\s\S]*bench <POC-ID>[\s\S]*selftest/);
      expect(HELP).toMatch(/Exit codes:[\s\S]*3 {2}nothing was run/);
    });

    it('does not advertise anything that is not implemented', () => {
      expect(HELP).not.toMatch(/not implemented|pending|coming soon/i);
    });

    it.each([
      [['bogus']],
      [['bench']],
      [['bench', 'poc01', '--seed', 'x']],
      [['dataset', 'generate']],
      [['bench', 'poc01', '--engine']],
    ])('exits 1 with a message for invalid arguments %j', async (args) => {
      const result = await cli(args);

      expect(result.code).toBe(EXIT.USAGE);
      expect(result.stderr).toMatch(/Use --help/);
      expect(result.stdout).toBe('');
    });
  });

  describe('bench', () => {
    it('fails explicitly, produces no results and exits 3 when no adapter is registered', async () => {
      const result = await cli(['bench', 'poc01', '--engine', 'idb', '--out', directory]);

      expect(result.code).toBe(EXIT.PRECONDITION);
      expect(result.stderr).toMatch(
        /No candidate adapter is registered for POC-01[\s\S]*Nothing was run and no results were produced/,
      );
      expect(result.json).toMatchObject({ ok: false, pocId: 'POC-01', registeredAdapters: [] });
      expect(await readdir(directory)).toEqual([]);
    });

    it('requires --engine and --out once adapters exist, and names the choices', async () => {
      const deps = dependencies([adapter()]);
      const noEngine = await cli(['bench', 'poc01', '--out', directory], deps);
      const noOut = await cli(['bench', 'poc01', '--engine', 'test-engine'], deps);

      expect(noEngine).toMatchObject({ code: EXIT.USAGE });
      expect(noEngine.stderr).toMatch(/--engine is required[\s\S]*test-engine/);
      expect(noOut).toMatchObject({ code: EXIT.USAGE });
      expect(noOut.stderr).toMatch(/--out <directory> is required/);
    });

    it('exits 3 for an unknown engine and lists the registered ones', async () => {
      const result = await cli(
        ['bench', 'poc01', '--engine', 'nope', '--out', directory],
        dependencies([adapter()]),
      );

      expect(result.code).toBe(EXIT.PRECONDITION);
      expect(result.json).toMatchObject({
        error: 'unknown engine nope',
        registeredAdapters: ['test-engine'],
      });
    });

    it('rejects options the adapter did not declare, and families it cannot consume', async () => {
      const deps = dependencies([adapter()]);
      const unknown = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory, '--typo', 'x'],
        deps,
      );
      const family = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory, '--family', 'DS-G'],
        deps,
      );

      expect(unknown).toMatchObject({ code: EXIT.USAGE });
      expect(unknown.stderr).toMatch(
        /Unknown option\(s\) for POC-01\/test-engine: --typo\. Adapter options: --vfs/,
      );
      expect(family).toMatchObject({ code: EXIT.USAGE });
      expect(family.stderr).toMatch(/supports DS-P, not DS-G/);
    });

    it('runs the real workflow and writes a verifiable raw file and report; exits 0', async () => {
      const result = await cli(
        [
          'bench',
          'poc01',
          '--engine',
          'test-engine',
          '--out',
          directory,
          '--seed',
          '5',
          '--dataset',
          'S',
          '--vfs',
          'opfs',
        ],
        dependencies([adapter()]),
      );

      expect(result.code).toBe(EXIT.OK);
      expect(result.json).toMatchObject({
        ok: true,
        pocId: 'POC-01',
        candidate: 'test-engine',
        seed: 5,
        failedOperations: 0,
        validity: { usableAsTechnicalResult: true },
      });
      expect(result.json.datasetId).toMatch(/^DS-P-5-[a-f0-9]{12}$/);
      expect(result.json.percentiles).toEqual({
        p50: expect.any(Number),
        p95: expect.any(Number),
        p99: expect.any(Number),
      });

      const report = JSON.parse(await readFile(result.json.reportPath, 'utf8'));

      expect(report.pocResults[0]).toMatchObject({
        scenario: 'scenario-opfs',
        candidate: 'test-engine',
        raw_uri: expect.stringMatching(/\.raw\.json$/),
      });
      expect(report.dataset.parameters).toMatchObject({ size: 'S', recordCount: 1000 });

      const verified = await cli(['verify', result.json.reportPath]);

      expect(verified.code).toBe(EXIT.OK);
      expect(verified.json).toMatchObject({
        verified: true,
        datasetRegenerated: true,
        rawFilesChecked: [result.json.rawPath],
      });
    });

    it('refuses to run, exits 3 and writes nothing when the environment is incomplete', async () => {
      const result = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        dependencies([adapter()], incompleteEnvironment()),
      );

      expect(result.code).toBe(EXIT.PRECONDITION);
      expect(result.stderr).toMatch(
        /environment manifest is incomplete \(missing: host\.cpu\.model[\s\S]*--storage-type/,
      );
      expect(result.json.missing).toContain('execution.powerMode');
      expect(await readdir(directory)).toEqual([]);
    });

    it('runs with --allow-incomplete-environment but marks the result as not usable', async () => {
      const result = await cli(
        [
          'bench',
          'poc01',
          '--engine',
          'test-engine',
          '--out',
          directory,
          '--allow-incomplete-environment',
        ],
        dependencies([adapter()], incompleteEnvironment()),
      );

      expect(result.code).toBe(EXIT.OK);
      expect(result.json.validity.usableAsTechnicalResult).toBe(false);
      expect(result.stderr).toMatch(/NOT usable as a technical result/);
    });

    it('exits 2 when operations fail, and still stores the failures', async () => {
      const failing = adapter({
        prepare: () => ({
          scenario: 's',
          operationMix: { x: 1 },
          runs: [
            {
              benchmark: { name: 'bad', warmupIterations: 0, iterations: 4 },
              operation: () => {
                throw new Error('engine exploded');
              },
            },
          ],
        }),
      });
      const result = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        dependencies([failing]),
      );

      expect(result.code).toBe(EXIT.FAILED);
      expect(result.json).toMatchObject({ ok: false, failedOperations: 4 });
      expect(
        JSON.parse(await readFile(result.json.reportPath, 'utf8')).pocResults[0].failures,
      ).toHaveLength(4);
    });

    it('always disposes the adapter session, even when the run fails', async () => {
      let disposed = 0;
      const deps = dependencies([
        adapter({
          prepare: () => ({
            scenario: 's',
            operationMix: { x: 1 },
            runs: [
              {
                benchmark: { name: 'cold', cacheState: 'cold', warmupIterations: 0 },
                operation: () => undefined,
              },
            ],
            dispose: () => {
              disposed += 1;
            },
          }),
        }),
      ]);
      const result = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        deps,
      );

      // A cold run without a reset hook is a defect in the adapter's run definition, not a user mistake.
      expect(result.code).toBe(EXIT.INTERNAL);
      expect(disposed).toBe(1);
    });

    it('does not overwrite results of an earlier run (exit 3)', async () => {
      const deps = dependencies([adapter()]);
      const first = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        deps,
      );
      const before = await readFile(first.json.reportPath, 'utf8');
      const second = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        deps,
      );

      expect(second.code).toBe(EXIT.PRECONDITION);
      expect(second.stderr).toMatch(/Refusing to overwrite/);
      expect(await readFile(first.json.reportPath, 'utf8')).toBe(before);
    });
  });

  describe('dataset', () => {
    it('generates a manifest for every family and is deterministic for a seed', async () => {
      const cases: string[][] = [
        ['--family', 'DS-P', '--records', '100'],
        ['--family', 'DS-G', '--nodes', '300', '--degree-distribution', 'power-law'],
        ['--family', 'DS-T', '--documents', '200', '--queries', '14'],
        ['--family', 'DS-I', '--files-per-category', '1'],
      ];

      for (const extra of cases) {
        const a = await cli(['dataset', 'generate', '--seed', '11', ...extra]);
        const b = await cli(['dataset', 'generate', '--seed', '11', ...extra]);
        const c = await cli(['dataset', 'generate', '--seed', '12', ...extra]);

        expect(a.code).toBe(EXIT.OK);
        expect(a.json.manifest.metadata.family).toBe(extra[1]);
        expect(a.json.manifest.metadata.seed).toBe(11);
        expect(b.json.manifest).toEqual(a.json.manifest);
        expect(c.json.manifest.metadata.checksum).not.toBe(a.json.manifest.metadata.checksum);
      }
    });

    it('defaults to the documented seed and size S', async () => {
      const result = await cli(['dataset', 'generate', '--family', 'DS-P']);

      expect(result.json.manifest.metadata.seed).toBe(20261115);
      expect(result.json.manifest.recordCounts.objects).toBe(1000);
    });

    it('writes the manifest to --out without overwriting, and verify reproduces it', async () => {
      const first = await cli([
        'dataset',
        'generate',
        '--family',
        'DS-P',
        '--records',
        '60',
        '--seed',
        '3',
        '--out',
        directory,
      ]);

      expect(first.json.manifestPath).toMatch(/DS-P-3-[a-f0-9]{12}\.manifest\.json$/);

      const verified = await cli(['dataset', 'verify', first.json.manifestPath]);
      const second = await cli([
        'dataset',
        'generate',
        '--family',
        'DS-P',
        '--records',
        '60',
        '--seed',
        '3',
        '--out',
        directory,
      ]);

      expect(verified).toMatchObject({ code: EXIT.OK });
      expect(verified.json).toMatchObject({ verified: true });
      expect(second.code).toBe(EXIT.PRECONDITION);
    });

    it('verify exits 2 for a manifest whose parameters were altered', async () => {
      const generated = await cli([
        'dataset',
        'generate',
        '--family',
        'DS-P',
        '--records',
        '60',
        '--out',
        directory,
      ]);
      const manifest = JSON.parse(await readFile(generated.json.manifestPath, 'utf8'));
      const altered = join(directory, 'altered.json');

      manifest.parameters.recordCount = 80;
      await writeFile(altered, JSON.stringify(manifest));

      const result = await cli(['dataset', 'verify', altered]);

      expect(result.code).toBe(EXIT.FAILED);
      expect(result.json.reasons.join()).toMatch(/checksum mismatch/);
    });

    it.each([
      [
        ['dataset', 'generate', '--family', 'DS-P', '--nodes', '10'],
        /--nodes does not apply to DS-P/,
      ],
      [
        ['dataset', 'generate', '--family', 'DS-G', '--records', '10'],
        /--records does not apply to DS-G/,
      ],
      [
        ['dataset', 'generate', '--family', 'DS-P', '--size', 'S', '--records', '100'],
        /either --size or --records/,
      ],
      [['dataset', 'generate', '--family', 'DS-C', '--size', 'S'], /does not apply to DS-C/],
      [
        ['dataset', 'generate', '--family', 'DS-P', '--include-largest'],
        /--include-largest does not apply/,
      ],
      [
        ['dataset', 'generate', '--family', 'DS-P', '--records', '5'],
        /recordCount must be an integer/,
      ],
      [
        ['dataset', 'generate', '--family', 'DS-G', '--size', 'S', '--degree-distribution', 'hub'],
        /distinct neighbours/,
      ],
      [
        [
          'dataset',
          'generate',
          '--family',
          'DS-T',
          '--documents',
          '200',
          '--languages',
          'synthetic-latin',
        ],
        /At least two languages/,
      ],
    ])('exits 1 with a clear message for %j', async (args, pattern) => {
      const result = await cli(args);

      expect(result.code).toBe(EXIT.USAGE);
      expect(result.stderr).toMatch(pattern);
    });

    it('verify exits 4 for a missing manifest file rather than reporting success', async () => {
      const result = await cli(['dataset', 'verify', join(directory, 'missing.json')]);

      expect(result.code).toBe(EXIT.INTERNAL);
      expect(result.json.ok).toBe(false);
    });
  });

  describe('verify', () => {
    it('exits 2 and lists the issues for a tampered report', async () => {
      const run = await cli(
        ['bench', 'poc01', '--engine', 'test-engine', '--out', directory],
        dependencies([adapter()]),
      );
      const report = JSON.parse(await readFile(run.json.reportPath, 'utf8'));

      report.pocResults[0].percentiles.p50 = 0.0000001;
      await writeFile(run.json.reportPath, JSON.stringify(report));

      const result = await cli(['verify', run.json.reportPath]);

      expect(result.code).toBe(EXIT.FAILED);
      expect(result.json.issues.join()).toMatch(/percentiles\.p50/);
    });
  });

  describe('ledger check', () => {
    it('reports counts for a healthy ledger, including an ignored torn tail', async () => {
      const path = join(directory, 'ledger.jsonl');

      await acknowledgeTransactionDurably(path, { transactionId: 'tx-1', recordIds: ['a'] });
      await acknowledgeTransactionDurably(path, { transactionId: 'tx-2', recordIds: ['b'] });
      await appendFile(path, '{"transactionId":"tx-3","ack');

      const result = await cli(['ledger', 'check', '--ledger', path]);

      expect(result.code).toBe(EXIT.OK);
      expect(result.json).toMatchObject({
        valid: true,
        acknowledgedTransactions: 2,
        truncatedTail: true,
        recoveryCheck: null,
      });
    });

    it('exits 2 for a corrupt ledger and names the line', async () => {
      const path = join(directory, 'ledger.jsonl');

      await writeFile(path, 'not json\n');

      const result = await cli(['ledger', 'check', '--ledger', path]);

      expect(result.code).toBe(EXIT.FAILED);
      expect(result.json).toMatchObject({ valid: false });
      expect(result.json.error).toMatch(/line 1/);
    });

    it('checks recovered transactions: passes when intact, exits 2 when one was lost', async () => {
      const path = join(directory, 'ledger.jsonl');
      const ledger = await acknowledgeTransactionDurably(path, {
        transactionId: 'tx-1',
        recordIds: ['a', 'b'],
      });
      const [entry] = ledger.transactions;
      const intact = join(directory, 'intact.json');
      const lost = join(directory, 'lost.json');

      await writeFile(
        intact,
        JSON.stringify([
          { transactionId: 'tx-1', recordIds: ['b', 'a'], checksum: entry?.checksum },
        ]),
      );
      await writeFile(lost, '[]');

      expect(await cli(['ledger', 'check', '--ledger', path, '--recovered', intact])).toMatchObject(
        { code: EXIT.OK },
      );

      const failed = await cli(['ledger', 'check', '--ledger', path, '--recovered', lost]);

      expect(failed.code).toBe(EXIT.FAILED);
      expect(failed.json.recoveryCheck.issues).toEqual([
        { transactionId: 'tx-1', type: 'missing', expectedRecordIds: ['a', 'b'] },
      ]);
    });

    it('rejects a recovered file that is not an array', async () => {
      const path = join(directory, 'ledger.jsonl');
      const bad = join(directory, 'bad.json');

      await writeFile(bad, '{}');

      const result = await cli(['ledger', 'check', '--ledger', path, '--recovered', bad]);

      expect(result.code).toBe(EXIT.USAGE);
    });
  });

  describe('adapters and selftest', () => {
    it('lists no adapters in WP-010', async () => {
      const result = await cli(['adapters']);

      expect(result).toMatchObject({ code: EXIT.OK });
      expect(result.json).toEqual({ adapters: [] });
    });

    it('lists registered adapters with their options', async () => {
      const result = await cli(['adapters'], dependencies([adapter()]));

      expect(result.json.adapters).toEqual([
        {
          pocId: 'POC-01',
          candidate: 'test-engine',
          description: 'adapter used only by CLI tests',
          datasetFamilies: ['DS-P'],
          options: ['vfs'],
        },
      ]);
    });

    it('runs the self-test through the CLI, exits 0, and labels its report as a self-test', async () => {
      const out = join(directory, 'selftest');
      const result = await cli(['selftest', '--out', out, '--seed', '4'], dependencies());

      expect(result.code).toBe(EXIT.OK);
      expect(result.json.passed).toBe(true);
      expect(JSON.parse(await readFile(result.json.artifacts.report, 'utf8'))).toMatchObject({
        purpose: 'harness-selftest',
        validity: { usableAsTechnicalResult: false },
      });
    }, 60_000);

    it('exits 2 when a self-test check fails (a rerun into the same directory)', async () => {
      const out = join(directory, 'selftest');

      await cli(['selftest', '--out', out], dependencies());

      const second = await cli(['selftest', '--out', out], dependencies());

      expect(second.code).toBe(EXIT.FAILED);
      expect(second.json.passed).toBe(false);
    }, 60_000);
  });
});
