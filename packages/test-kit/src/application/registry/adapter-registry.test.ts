import { describe, expect, it } from 'vitest';
import { invalid } from '../../testing/invalid.js';
import {
  AdapterRegistry,
  createAdapterRegistry,
  isPocId,
  normalizePocId,
  POC_IDS,
  type PocAdapter,
} from './adapter-registry.js';

const adapter = (overrides: Partial<PocAdapter> = {}): PocAdapter => ({
  pocId: 'POC-01',
  candidate: 'candidate-a',
  description: 'test adapter',
  datasetFamilies: ['DS-P'],
  optionNames: [],
  prepare: () => ({ scenario: 's', operationMix: { x: 1 }, runs: [] }),
  ...overrides,
});

describe('POC ids', () => {
  it('lists the ten documented POCs', () => {
    expect(POC_IDS).toHaveLength(10);
    expect(POC_IDS[0]).toBe('POC-01');
    expect(POC_IDS[9]).toBe('POC-10');
  });

  it.each([
    ['poc01', 'POC-01'],
    ['POC-01', 'POC-01'],
    ['poc-10', 'POC-10'],
    [' Poc05 ', 'POC-05'],
  ])('normalises %s to %s', (input, expected) => {
    expect(normalizePocId(input)).toBe(expected);
  });

  it.each(['poc00', 'poc11', 'poc1', 'poc001', 'wp-011', '', 'poc-xx'])('rejects %s', (input) => {
    expect(normalizePocId(input)).toBeNull();
  });

  it('type-guards canonical ids only', () => {
    expect(isPocId('POC-03')).toBe(true);
    expect(isPocId('poc03')).toBe(false);
  });
});

describe('AdapterRegistry', () => {
  it('ships empty: WP-010 contains no candidate adapters', () => {
    expect(createAdapterRegistry().list()).toEqual([]);
  });

  it('registers, finds and lists adapters in a stable order', () => {
    const registry = new AdapterRegistry()
      .register(adapter({ pocId: 'POC-02', candidate: 'b' }))
      .register(adapter({ candidate: 'z' }))
      .register(adapter({ candidate: 'a' }));

    expect(registry.find('POC-01', 'a')?.candidate).toBe('a');
    expect(registry.find('POC-01', 'missing')).toBeUndefined();
    expect(registry.list().map((a) => `${a.pocId}/${a.candidate}`)).toEqual([
      'POC-01/a',
      'POC-01/z',
      'POC-02/b',
    ]);
    expect(registry.list('POC-02')).toHaveLength(1);
  });

  it('rejects duplicate, malformed and empty registrations', () => {
    const registry = new AdapterRegistry().register(adapter());

    expect(() => registry.register(adapter())).toThrow(/already registered/);
    expect(() => registry.register(adapter({ pocId: invalid('POC-99') }))).toThrow(RangeError);
    expect(() => registry.register(adapter({ candidate: ' ' }))).toThrow(RangeError);
    expect(() => registry.register(adapter({ candidate: 'other', datasetFamilies: [] }))).toThrow(
      RangeError,
    );
  });
});
