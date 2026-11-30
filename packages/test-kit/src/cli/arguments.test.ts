import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED, parseCliArguments, UsageError } from './arguments.js';

const parse = (...args: string[]) => parseCliArguments(args);

describe('parseCliArguments', () => {
  describe('help', () => {
    it('returns help without arguments or when requested anywhere', () => {
      expect(parse()).toEqual({ command: 'help' });
      expect(parse('--help')).toEqual({ command: 'help' });
      expect(parse('-h')).toEqual({ command: 'help' });
      expect(parse('bench', 'poc01', '--help')).toEqual({ command: 'help' });
    });
  });

  describe('bench', () => {
    it('parses common benchmark arguments and canonicalises the POC identifier', () => {
      expect(
        parse(
          'bench',
          'poc01',
          '--seed',
          '20261115',
          '--dataset',
          'M',
          '--engine',
          'idb',
          '--out',
          'results/',
        ),
      ).toEqual({
        command: 'bench',
        pocId: 'POC-01',
        seed: 20261115,
        size: 'M',
        options: { seed: '20261115', dataset: 'M', engine: 'idb', out: 'results/' },
        environment: { allowIncompleteEnvironment: false },
      });
    });

    it.each([['poc01'], ['POC-01'], ['Poc-01'], ['poc-01']])(
      'accepts the POC identifier spelling %s',
      (spelling) => {
        expect(parse('bench', spelling, '--engine', 'x', '--out', 'o')).toMatchObject({
          pocId: 'POC-01',
        });
      },
    );

    it('uses the documented default seed when none is given', () => {
      expect(parse('bench', 'poc02')).toMatchObject({ seed: DEFAULT_SEED });
      expect(DEFAULT_SEED).toBe(20261115);
    });

    it('passes adapter-specific options through untouched for later validation against the adapter', () => {
      expect(
        parse(
          'bench',
          'poc03',
          '--files',
          'DS-A',
          '--vfs',
          'opfs',
          '--kill-points',
          'before-commit,after-commit',
        ),
      ).toMatchObject({
        options: { files: 'DS-A', vfs: 'opfs', 'kill-points': 'before-commit,after-commit' },
      });
    });

    it('parses executor-declared environment values and the incomplete-environment override', () => {
      expect(
        parse(
          'bench',
          'poc01',
          '--storage-type',
          'nvme',
          '--power-mode',
          'plugged-in',
          '--package-manager',
          'pnpm@12.21.0',
          '--allow-incomplete-environment',
        ),
      ).toMatchObject({
        environment: {
          storageType: 'nvme',
          powerMode: 'plugged-in',
          packageManager: { name: 'pnpm', version: '12.21.0' },
          allowIncompleteEnvironment: true,
        },
      });
    });

    it.each([
      ['an unknown POC', ['bench', 'poc11'], /POC identifier/],
      ['POC zero', ['bench', 'poc00'], /POC identifier/],
      ['a missing POC', ['bench'], /Missing required argument/],
      ['a non-POC word', ['bench', 'wp-011'], /POC identifier/],
      ['an option without a value', ['bench', 'poc01', '--engine'], /--engine requires a value/],
      [
        'an option followed by another option',
        ['bench', 'poc01', '--engine', '--out', 'x'],
        /--engine requires a value/,
      ],
      ['a blank value', ['bench', 'poc01', '--engine', '  '], /cannot be empty/],
      ['an empty option name', ['bench', 'poc01', '--'], /Option name cannot be empty/],
      [
        'a duplicate option',
        ['bench', 'poc01', '--seed', '1', '--seed', '2'],
        /Duplicate option: --seed/,
      ],
      [
        'a duplicate flag',
        ['bench', 'poc01', '--allow-incomplete-environment', '--allow-incomplete-environment'],
        /Duplicate option/,
      ],
      ['a stray positional', ['bench', 'poc01', 'extra'], /Unexpected argument: extra/],
      ['a negative seed', ['bench', 'poc01', '--seed', '-1'], /--seed must be an integer/],
      ['a fractional seed', ['bench', 'poc01', '--seed', '1.5'], /--seed must be an integer/],
      ['a non-numeric seed', ['bench', 'poc01', '--seed', 'abc'], /--seed must be an integer/],
      [
        'a seed beyond 32 bits',
        ['bench', 'poc01', '--seed', '4294967296'],
        /--seed must be an integer in \[0, 4294967295\]/,
      ],
      ['an invalid dataset size', ['bench', 'poc01', '--dataset', 'XL'], /must be one of: S, M, L/],
      ['an invalid family', ['bench', 'poc01', '--family', 'DS-Z'], /--family must be one of/],
      [
        'a malformed package manager',
        ['bench', 'poc01', '--package-manager', 'pnpm'],
        /name@version/,
      ],
    ])('rejects %s', (_name, args, pattern) => {
      expect(() => parseCliArguments(args)).toThrow(pattern);
      expect(() => parseCliArguments(args)).toThrow(UsageError);
    });

    it('accepts the largest valid seed and zero', () => {
      expect(parse('bench', 'poc01', '--seed', '0')).toMatchObject({ seed: 0 });
      expect(parse('bench', 'poc01', '--seed', '4294967295')).toMatchObject({ seed: 4294967295 });
    });
  });

  describe('dataset', () => {
    it('parses generate with a preset size', () => {
      expect(
        parse(
          'dataset',
          'generate',
          '--family',
          'DS-P',
          '--size',
          'M',
          '--seed',
          '7',
          '--out',
          'o',
        ),
      ).toEqual({
        command: 'dataset-generate',
        family: 'DS-P',
        seed: 7,
        size: 'M',
        options: { family: 'DS-P', size: 'M', seed: '7', out: 'o' },
        includeLargest: false,
        out: 'o',
      });
    });

    it('parses family-specific options and flags', () => {
      expect(
        parse(
          'dataset',
          'generate',
          '--family',
          'DS-G',
          '--nodes',
          '500',
          '--degree-distribution',
          'hub',
          '--edge-factor',
          '8',
        ),
      ).toMatchObject({
        family: 'DS-G',
        options: { nodes: '500', 'degree-distribution': 'hub', 'edge-factor': '8' },
      });
      expect(parse('dataset', 'generate', '--family', 'DS-A', '--include-largest')).toMatchObject({
        includeLargest: true,
      });
    });

    it.each([
      ['no family', ['dataset', 'generate'], /--family is required/],
      [
        'an unknown family',
        ['dataset', 'generate', '--family', 'DS-X'],
        /--family is required and must be one of/,
      ],
      [
        'an unknown option',
        ['dataset', 'generate', '--family', 'DS-P', '--sed', '1'],
        /Unknown option: --sed/,
      ],
      [
        'a zero count',
        ['dataset', 'generate', '--family', 'DS-P', '--records', '0'],
        /--records must be a positive integer/,
      ],
      [
        'a fractional count',
        ['dataset', 'generate', '--family', 'DS-G', '--nodes', '10.5'],
        /--nodes must be a positive integer/,
      ],
      [
        'an oversized count',
        ['dataset', 'generate', '--family', 'DS-T', '--documents', '9999999'],
        /--documents must be a positive integer/,
      ],
      [
        'a bad size',
        ['dataset', 'generate', '--family', 'DS-P', '--size', 'XS'],
        /must be one of: S, M, L/,
      ],
      ['an unknown subcommand', ['dataset', 'build'], /Unknown dataset subcommand: build/],
      ['a missing subcommand', ['dataset'], /Unknown dataset subcommand: \(none\)/],
      ['verify without a file', ['dataset', 'verify'], /Missing required argument/],
    ])('rejects %s', (_name, args, pattern) => {
      expect(() => parseCliArguments(args)).toThrow(pattern);
    });

    it('parses verify', () => {
      expect(parse('dataset', 'verify', 'm.json')).toEqual({
        command: 'dataset-verify',
        manifestPath: 'm.json',
      });
    });
  });

  describe('other commands', () => {
    it('parses adapters, verify, ledger check and selftest', () => {
      expect(parse('adapters')).toEqual({ command: 'adapters' });
      expect(parse('verify', 'r.json')).toEqual({
        command: 'verify',
        reportPath: 'r.json',
        skipDatasetRegeneration: false,
      });
      expect(parse('verify', 'r.json', '--skip-dataset-regeneration')).toMatchObject({
        skipDatasetRegeneration: true,
      });
      expect(parse('ledger', 'check', '--ledger', 'l.jsonl')).toEqual({
        command: 'ledger-check',
        ledgerPath: 'l.jsonl',
      });
      expect(
        parse('ledger', 'check', '--ledger', 'l.jsonl', '--recovered', 'r.json'),
      ).toMatchObject({ recoveredPath: 'r.json' });
      expect(parse('selftest', '--out', 'o', '--seed', '3')).toMatchObject({
        command: 'selftest',
        out: 'o',
        seed: 3,
      });
    });

    it.each([
      ['an unknown command', ['frobnicate'], /Unknown command: frobnicate/],
      ['adapters with arguments', ['adapters', 'x'], /Unexpected argument/],
      ['ledger check without --ledger', ['ledger', 'check'], /--ledger <file> is required/],
      ['ledger with a bad subcommand', ['ledger', 'repair'], /Unknown ledger subcommand/],
      ['selftest without --out', ['selftest'], /--out <directory> is required/],
      ['verify without a report', ['verify'], /Missing required argument/],
      ['verify with an extra option', ['verify', 'r.json', '--oops'], /Unknown option: --oops/],
    ])('rejects %s', (_name, args, pattern) => {
      expect(() => parseCliArguments(args)).toThrow(pattern);
    });
  });
});
