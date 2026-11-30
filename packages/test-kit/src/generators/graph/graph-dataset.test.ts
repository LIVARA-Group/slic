import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import { invalid } from '../../testing/invalid.js';
import { PREDICATE_CLASSES } from '../shared/predicates.js';
import {
  calculateGraphDatasetChecksum,
  GRAPH_NO_TIME,
  type GraphDatasetData,
  generateGraphDataset,
  graphDegree,
  validateGraphDataset,
} from './graph-dataset.js';

const SEED = 20261115;
const base = { seed: SEED, nodeCount: 2_000 };

function degrees(data: GraphDatasetData): Uint32Array {
  const degree = new Uint32Array(data.nodeCount);

  for (let i = 0; i < data.source.length; i += 1) {
    degree[defined(data.source[i])] = (degree[defined(data.source[i])] ?? 0) + 1;
    degree[defined(data.target[i])] = (degree[defined(data.target[i])] ?? 0) + 1;
  }

  return degree;
}

describe('generateGraphDataset', () => {
  it('produces nodes x edgeFactor edges with valid endpoints and no self-loops', () => {
    for (const edgeFactor of [5, 12, 20]) {
      const { data, manifest } = generateGraphDataset({ ...base, edgeFactor });

      expect(data.source.length).toBe(2_000 * edgeFactor);
      expect(manifest.recordCounts).toMatchObject({ nodes: 2_000, edges: 2_000 * edgeFactor });
      expect(validateGraphDataset(data)).toEqual([]);
    }
  });

  it('has at least 12 predicate types spanning all seven documented classes, all in use', () => {
    const { data, manifest } = generateGraphDataset(base);
    const used = new Set(data.predicate);
    const classes = new Set([...used].map((index) => data.predicates[index]?.class));

    expect(data.predicates.length).toBeGreaterThanOrEqual(12);
    expect(used.size).toBe(data.predicates.length);
    expect([...classes].sort((a, b) => String(a).localeCompare(String(b)))).toEqual(
      [...PREDICATE_CLASSES].sort((a, b) => a.localeCompare(b)),
    );
    expect(manifest.distribution['predicateClass.provenance']).toBeGreaterThan(0);
  });

  it('marks the requested share of edges temporal with well-formed intervals', () => {
    const { data, manifest } = generateGraphDataset({ ...base, temporalFraction: 0.3 });
    const share = (manifest.recordCounts.temporalEdges ?? 0) / data.source.length;

    expect(share).toBeGreaterThan(0.27);
    expect(share).toBeLessThan(0.33);
    expect(
      data.validToDay.some(
        (day, i) => day === GRAPH_NO_TIME && data.validFromDay[i] !== GRAPH_NO_TIME,
      ),
    ).toBe(true);
    expect(
      generateGraphDataset({ ...base, temporalFraction: 0 }).manifest.recordCounts.temporalEdges,
    ).toBe(0);
  });

  describe('degree distributions', () => {
    it('uniform: no node is extremely popular', () => {
      const degree = degrees(generateGraphDataset({ ...base, degreeDistribution: 'uniform' }).data);

      expect(Math.max(...degree)).toBeLessThan(60); // mean 10
    });

    it('power-law: heavy tail far above the uniform maximum', () => {
      const uniformMax = Math.max(...degrees(generateGraphDataset(base).data));
      const heavy = generateGraphDataset({ ...base, degreeDistribution: 'power-law' });

      expect(Math.max(...degrees(heavy.data))).toBeGreaterThan(uniformMax * 5);
      expect(validateGraphDataset(heavy.data)).toEqual([]);
    });

    it('hub: exactly the requested hubs reach the requested degree, with distinct neighbours', () => {
      const { data, manifest } = generateGraphDataset({
        ...base,
        edgeFactor: 10,
        degreeDistribution: 'hub',
        hubCount: 3,
        hubDegree: 500,
      });
      const degree = degrees(data);
      const hubs = [...degree.keys()].filter((node) => defined(degree[node]) >= 500);

      expect(hubs).toHaveLength(3);
      expect(manifest.distribution['degree.nodesAtOrAboveHubThreshold']).toBe(3);

      for (const hub of hubs) {
        const neighbours = new Set<number>();

        for (let i = 0; i < data.source.length; i += 1) {
          if (data.source[i] === hub) neighbours.add(defined(data.target[i]));

          if (data.target[i] === hub) neighbours.add(defined(data.source[i]));
        }

        expect(neighbours.size).toBeGreaterThanOrEqual(500);
      }

      expect(graphDegree(data, defined(hubs[0]))).toBe(degree[defined(hubs[0])]);
      expect(validateGraphDataset(data)).toEqual([]);
    });

    it('hub: the documented 10^4 degree is impossible on a 10^4-node graph and is rejected', () => {
      expect(() => generateGraphDataset({ seed: 1, size: 'S', degreeDistribution: 'hub' })).toThrow(
        /distinct neighbours/,
      );
    });

    it('hub: supports the documented minimum degree on a graph large enough', () => {
      const { data } = generateGraphDataset({
        seed: 1,
        nodeCount: 12_000,
        degreeDistribution: 'hub',
        hubCount: 2,
      });
      const degree = degrees(data);

      expect(degree.filter((value) => value >= 10_000)).toHaveLength(2);
    });
  });

  describe('determinism', () => {
    const first = generateGraphDataset({ ...base, degreeDistribution: 'power-law' });

    it('same seed and configuration give identical data and manifest', () => {
      const again = generateGraphDataset({ ...base, degreeDistribution: 'power-law' });

      expect(again.data).toEqual(first.data);
      expect(again.manifest).toEqual(first.manifest);
    });

    it('different seed, size or distribution changes the checksum', () => {
      for (const other of [
        { ...base, seed: SEED + 1, degreeDistribution: 'power-law' as const },
        { ...base, nodeCount: 2_001, degreeDistribution: 'power-law' as const },
        { ...base, degreeDistribution: 'uniform' as const },
      ]) {
        expect(generateGraphDataset(other).manifest.metadata.checksum).not.toBe(
          first.manifest.metadata.checksum,
        );
      }
    });

    it('a single changed edge, predicate or interval changes the checksum', () => {
      const { parameters, metadata } = first.manifest;

      expect(calculateGraphDatasetChecksum(SEED, parameters, first.data)).toBe(metadata.checksum);

      const tweaks: Array<(d: GraphDatasetData) => GraphDatasetData> = [
        (d) => ({
          ...d,
          target: Uint32Array.from(d.target, (v, i) => (i === 7 ? (v + 1) % d.nodeCount : v)),
        }),
        (d) => ({
          ...d,
          predicate: Uint8Array.from(d.predicate, (v, i) => (i === 0 ? (v + 1) % 12 : v)),
        }),
        (d) => ({
          ...d,
          validFromDay: Int32Array.from(d.validFromDay, (v, i) => (i === 3 ? v + 1 : v)),
        }),
      ];

      for (const tweak of tweaks) {
        expect(calculateGraphDatasetChecksum(SEED, parameters, tweak(first.data))).not.toBe(
          metadata.checksum,
        );
      }
    });
  });

  it('emits a valid manifest with parameters and limitations', () => {
    const { manifest } = generateGraphDataset(base);

    expect(validateDatasetManifest(manifest)).toEqual([]);
    expect(manifest.metadata.family).toBe('DS-G');
    expect(manifest.parameters).toMatchObject({
      nodeCount: 2_000,
      degreeDistribution: 'uniform',
      edgeFactor: 5,
    });
    expect(manifest.limitations.join(' ')).toMatch(/10\^4-node graph/);
  });

  it('detects structural defects', () => {
    const { data } = generateGraphDataset({ seed: 1, nodeCount: 50 });
    const loop = {
      ...data,
      target: Uint32Array.from(data.target, (v, i) => (i === 0 ? defined(data.source[0]) : v)),
    };
    const range = {
      ...data,
      source: Uint32Array.from(data.source, (v, i) => (i === 0 ? 9_999 : v)),
    };

    expect(validateGraphDataset(loop).join()).toMatch(/self-loop/);
    expect(validateGraphDataset(range).join()).toMatch(/out of range/);
  });

  describe('rejects invalid configuration', () => {
    it.each([
      ['neither size nor nodeCount', { seed: 1 }],
      ['both size and nodeCount', { seed: 1, size: 'S' as const, nodeCount: 10 }],
      ['unknown size', { seed: 1, size: invalid('XL') }],
      ['one node', { seed: 1, nodeCount: 1 }],
      ['fractional nodes', { seed: 1, nodeCount: 10.5 }],
      ['edge factor below 5', { seed: 1, nodeCount: 100, edgeFactor: 4 }],
      ['edge factor above 20', { seed: 1, nodeCount: 100, edgeFactor: 21 }],
      ['unknown distribution', { seed: 1, nodeCount: 100, degreeDistribution: invalid('ring') }],
      ['exponent <= 1', { seed: 1, nodeCount: 100, powerLawExponent: 1 }],
      ['temporal fraction > 1', { seed: 1, nodeCount: 100, temporalFraction: 1.1 }],
      [
        'hubs exceed edge budget',
        {
          seed: 1,
          nodeCount: 100,
          degreeDistribution: 'hub' as const,
          hubCount: 50,
          hubDegree: 50,
        },
      ],
      ['zero hubs', { seed: 1, nodeCount: 100, degreeDistribution: 'hub' as const, hubCount: 0 }],
      ['invalid seed', { seed: -5, nodeCount: 100 }],
    ])('%s', (_name, options) => {
      expect(() => generateGraphDataset(options)).toThrow(
        /Provide exactly|must|needs|exceeds|Seed/,
      );
    });
  });
});
