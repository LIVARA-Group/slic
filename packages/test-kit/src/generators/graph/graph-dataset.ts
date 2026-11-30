import type { JsonValue } from '../../core/dataset/canonical-json.js';
import { DatasetChecksum } from '../../core/dataset/checksum.js';
import { createDatasetManifest, type GeneratedDataset } from '../../core/dataset/dataset.js';
import { SeededRandom } from '../../core/random/seeded-random.js';
import { defined } from '../../core/util/defined.js';
import {
  SYNTHETIC_PREDICATE_WEIGHTS,
  SYNTHETIC_PREDICATES,
  type SyntheticPredicate,
} from '../shared/predicates.js';

export const GRAPH_DATASET_GENERATOR_VERSION = '1.0.0';

/** POC-03: nodes 10^4 / 10^5 / 10^6. */
export const GRAPH_DATASET_SIZES = { S: 10_000, M: 100_000, L: 1_000_000 } as const;
export type GraphDatasetSize = keyof typeof GRAPH_DATASET_SIZES;

/** POC-03: uniform, power-law (heavy tail) and "hub" degree distributions. */
export const GRAPH_DEGREE_DISTRIBUTIONS = ['uniform', 'power-law', 'hub'] as const;
export type GraphDegreeDistribution = (typeof GRAPH_DEGREE_DISTRIBUTIONS)[number];

/** POC-03: edges are 5x-20x the node count. */
export const GRAPH_EDGE_FACTOR = { min: 5, max: 20 } as const;

/** POC-03: a hub has at least 10^4 neighbours. */
export const GRAPH_HUB_DEGREE = 10_000;

/** Valid-time resolution is one day, counted from this instant. */
export const GRAPH_TEMPORAL_EPOCH_MS = Date.UTC(2020, 0, 1);
export const GRAPH_NO_TIME = -1;

export interface GraphDatasetOptions {
  seed: number;
  /** Documented preset. Exactly one of `size` and `nodeCount` is required. */
  size?: GraphDatasetSize;
  nodeCount?: number;
  degreeDistribution?: GraphDegreeDistribution;
  /** Edges per node, within 5-20. Default 5. */
  edgeFactor?: number;
  /** Power-law tail exponent (> 1; smaller = heavier tail). Default 2.2. */
  powerLawExponent?: number;
  /** Number of hubs for the `hub` distribution. Default 3. */
  hubCount?: number;
  /** Neighbours per hub. Default 10 000 (the documented minimum). */
  hubDegree?: number;
  /** Share of edges that carry a valid-time interval. Default 0.3. */
  temporalFraction?: number;
}

/**
 * Compact edge list. Edge i is
 * `source[i] -> target[i]` with predicate index `predicate[i]` into `predicates`.
 * `validFromDay`/`validToDay` are days since {@link GRAPH_TEMPORAL_EPOCH_MS};
 * GRAPH_NO_TIME in validFromDay means "not temporal", and in validToDay on a
 * temporal edge means "open-ended".
 */
export interface GraphDatasetData {
  nodeCount: number;
  predicates: readonly SyntheticPredicate[];
  source: Uint32Array;
  target: Uint32Array;
  predicate: Uint8Array;
  validFromDay: Int32Array;
  validToDay: Int32Array;
}

export function graphNodeId(index: number): string {
  return `node_${String(index + 1).padStart(7, '0')}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Distinct values in [0, limit) excluding `exclude`, by Floyd's algorithm. */
function sampleDistinct(
  random: SeededRandom,
  count: number,
  limit: number,
  exclude: number,
): number[] {
  const universe = limit - 1;
  const chosen = new Set<number>();

  for (let j = universe - count; j < universe; j += 1) {
    const t = random.integer(0, j);

    chosen.add(chosen.has(t) ? j : t);
  }

  // Map the compact range [0, limit-1) onto [0, limit) \ {exclude}.
  return [...chosen].sort((a, b) => a - b).map((value) => (value >= exclude ? value + 1 : value));
}

function validate(options: GraphDatasetOptions) {
  const { size, nodeCount } = options;

  if ((size === undefined) === (nodeCount === undefined)) {
    throw new TypeError('Provide exactly one of size and nodeCount');
  }

  let nodes: number;

  if (size !== undefined) {
    if (!Object.hasOwn(GRAPH_DATASET_SIZES, size)) {
      throw new RangeError('size must be one of: S, M, L');
    }

    nodes = GRAPH_DATASET_SIZES[size];
  } else {
    nodes = defined(nodeCount);
  }

  if (!Number.isSafeInteger(nodes) || nodes < 2 || nodes > 10_000_000) {
    throw new RangeError('nodeCount must be an integer in [2, 10000000]');
  }

  const distribution = options.degreeDistribution ?? 'uniform';

  if (!(GRAPH_DEGREE_DISTRIBUTIONS as readonly string[]).includes(distribution)) {
    throw new RangeError(
      `degreeDistribution must be one of: ${GRAPH_DEGREE_DISTRIBUTIONS.join(', ')}`,
    );
  }

  const edgeFactor = options.edgeFactor ?? GRAPH_EDGE_FACTOR.min;

  if (!(edgeFactor >= GRAPH_EDGE_FACTOR.min && edgeFactor <= GRAPH_EDGE_FACTOR.max)) {
    throw new RangeError(
      `edgeFactor must be within [${GRAPH_EDGE_FACTOR.min}, ${GRAPH_EDGE_FACTOR.max}]`,
    );
  }

  const edgeCount = Math.round(nodes * edgeFactor);
  const exponent = options.powerLawExponent ?? 2.2;

  if (!(exponent > 1) || !Number.isFinite(exponent)) {
    throw new RangeError('powerLawExponent must be a finite number greater than 1');
  }

  const temporalFraction = options.temporalFraction ?? 0.3;

  if (!(temporalFraction >= 0 && temporalFraction <= 1)) {
    throw new RangeError('temporalFraction must be in [0, 1]');
  }

  const hubCount = options.hubCount ?? 3;
  const hubDegree = options.hubDegree ?? GRAPH_HUB_DEGREE;

  if (distribution === 'hub') {
    if (!Number.isSafeInteger(hubCount) || hubCount < 1 || hubCount > nodes) {
      throw new RangeError('hubCount must be an integer in [1, nodeCount]');
    }

    if (!Number.isSafeInteger(hubDegree) || hubDegree < 1) {
      throw new RangeError('hubDegree must be a positive integer');
    }

    if (hubDegree > nodes - 1) {
      throw new RangeError(
        `A hub needs ${hubDegree} distinct neighbours but the graph has only ${nodes - 1} other nodes; ` +
          'the documented hub profile (>= 10^4 neighbours) requires more than 10^4 nodes',
      );
    }

    if (hubCount * hubDegree > edgeCount) {
      throw new RangeError('hubCount * hubDegree exceeds the number of edges');
    }
  }

  return {
    nodes,
    distribution,
    edgeFactor,
    edgeCount,
    exponent,
    temporalFraction,
    hubCount,
    hubDegree,
  };
}

export function calculateGraphDatasetChecksum(
  seed: number,
  parameters: Record<string, JsonValue>,
  data: GraphDatasetData,
): string {
  return new DatasetChecksum({
    family: 'DS-G',
    seed,
    generatorVersion: GRAPH_DATASET_GENERATOR_VERSION,
  })
    .addJson('parameters', parameters)
    .addJson('predicates', data.predicates)
    .addTypedArray('source', data.source)
    .addTypedArray('target', data.target)
    .addTypedArray('predicate', data.predicate)
    .addTypedArray('validFromDay', data.validFromDay)
    .addTypedArray('validToDay', data.validToDay)
    .digest();
}

export function generateGraphDataset(
  options: GraphDatasetOptions,
): GeneratedDataset<GraphDatasetData> {
  const v = validate(options);
  const root = new SeededRandom(options.seed);
  const endpointRandom = root.fork('endpoints');
  const labelRandom = root.fork('labels');
  const timeRandom = root.fork('time');
  const { nodes, edgeCount } = v;

  const source = new Uint32Array(edgeCount);
  const target = new Uint32Array(edgeCount);
  const predicate = new Uint8Array(edgeCount);
  const validFromDay = new Int32Array(edgeCount).fill(GRAPH_NO_TIME);
  const validToDay = new Int32Array(edgeCount).fill(GRAPH_NO_TIME);

  // Bijection that decouples node id from popularity rank.
  let multiplier = Math.max(1, Math.floor(nodes / 3) | 1);

  while (gcd(multiplier, nodes) !== 1) {
    multiplier += 2;
  }

  const offset = endpointRandom.integer(0, nodes - 1);
  const permute = (rank: number): number => (rank * multiplier + offset) % nodes;

  let written = 0;
  const hubs: number[] = [];

  if (v.distribution === 'hub') {
    const hubRandom = root.fork('hubs');

    for (const hub of sampleDistinct(hubRandom, v.hubCount, nodes + 1, nodes).slice(
      0,
      v.hubCount,
    )) {
      hubs.push(hub);
    }

    for (const hub of hubs) {
      for (const neighbour of sampleDistinct(hubRandom, v.hubDegree, nodes, hub)) {
        const outgoing = hubRandom.chance(0.5);

        source[written] = outgoing ? hub : neighbour;
        target[written] = outgoing ? neighbour : hub;
        written += 1;
      }
    }
  }

  const pickTarget = (): number => {
    if (v.distribution === 'power-law') {
      // Pareto-distributed rank: P(rank >= r) ~ r^-(exponent-1).
      const rank = Math.floor((1 - endpointRandom.next()) ** (-1 / (v.exponent - 1))) - 1;

      return permute(Math.min(rank, nodes - 1));
    }

    return endpointRandom.integer(0, nodes - 1);
  };

  for (; written < edgeCount; written += 1) {
    const from = endpointRandom.integer(0, nodes - 1);
    let to = pickTarget();

    while (to === from) {
      to = pickTarget();
    }

    source[written] = from;
    target[written] = to;
  }

  for (let index = 0; index < edgeCount; index += 1) {
    predicate[index] = labelRandom.weightedIndex(SYNTHETIC_PREDICATE_WEIGHTS);

    if (timeRandom.chance(v.temporalFraction)) {
      const from = timeRandom.integer(0, 3_650);

      validFromDay[index] = from;
      validToDay[index] = timeRandom.chance(0.2)
        ? GRAPH_NO_TIME
        : from + timeRandom.integer(1, 1_825);
    }
  }

  const data: GraphDatasetData = {
    nodeCount: nodes,
    predicates: SYNTHETIC_PREDICATES,
    source,
    target,
    predicate,
    validFromDay,
    validToDay,
  };

  const parameters: Record<string, JsonValue> = {
    size: options.size ?? null,
    nodeCount: nodes,
    degreeDistribution: v.distribution,
    edgeFactor: v.edgeFactor,
    edgeCount,
    powerLawExponent: v.exponent,
    hubCount: v.distribution === 'hub' ? v.hubCount : 0,
    hubDegree: v.distribution === 'hub' ? v.hubDegree : 0,
    temporalFraction: v.temporalFraction,
    temporalResolution: 'day',
    temporalEpoch: new Date(GRAPH_TEMPORAL_EPOCH_MS).toISOString(),
  };

  const checksum = calculateGraphDatasetChecksum(options.seed, parameters, data);

  return {
    data,
    manifest: createDatasetManifest({
      family: 'DS-G',
      seed: options.seed,
      generatorVersion: GRAPH_DATASET_GENERATOR_VERSION,
      checksum,
      parameters,
      recordCounts: {
        nodes,
        edges: edgeCount,
        predicates: SYNTHETIC_PREDICATES.length,
        temporalEdges: countTemporal(data),
      },
      distribution: measureGraph(data, v.hubDegree),
      limitations: [
        'Predicate names and weights are a synthetic vocabulary (12 predicates, all 7 documented classes); the product predicate catalogue is not specified in this repository edition.',
        'Provenance edges are edges whose predicate class is "provenance" (derived_from, extracted_from); no separate provenance record model is generated.',
        'Valid-time intervals have day resolution; transaction time and precision enumerations are not modelled.',
        'The share of temporal edges (default 0.3) and the power-law exponent (default 2.2) are generator parameters; the documentation fixes neither.',
        'The hub profile needs more than hubDegree nodes: the documented ">= 10^4 neighbours" cannot be met with distinct neighbours on a 10^4-node graph (S).',
        'Multi-edges between the same node pair are possible (with independently drawn predicates); self-loops are not.',
        'Synthetic degree distributions may differ from real user graphs.',
      ],
    }),
  };
}

function countTemporal(data: GraphDatasetData): number {
  let count = 0;

  for (const day of data.validFromDay) {
    if (day !== GRAPH_NO_TIME) count += 1;
  }

  return count;
}

function measureGraph(data: GraphDatasetData, hubDegree: number): Record<string, number> {
  const degree = new Uint32Array(data.nodeCount);

  for (let index = 0; index < data.source.length; index += 1) {
    degree[defined(data.source[index])] = (degree[defined(data.source[index])] ?? 0) + 1;
    degree[defined(data.target[index])] = (degree[defined(data.target[index])] ?? 0) + 1;
  }

  let max = 0;
  let isolated = 0;
  let hubs = 0;
  const histogram: Record<string, number> = {};

  for (const value of degree) {
    if (value > max) max = value;

    if (value === 0) isolated += 1;

    if (value >= hubDegree) hubs += 1;

    const bucket = value === 0 ? 0 : Math.floor(Math.log2(value)) + 1;
    const key = `degree.log2Bucket.${String(bucket).padStart(2, '0')}`;

    histogram[key] = (histogram[key] ?? 0) + 1;
  }

  const perPredicate: Record<string, number> = {};
  const perClass: Record<string, number> = {};

  for (const index of data.predicate) {
    const entry = data.predicates[index];

    if (!entry) continue;

    perPredicate[`predicate.${entry.name}`] = (perPredicate[`predicate.${entry.name}`] ?? 0) + 1;
    perClass[`predicateClass.${entry.class}`] =
      (perClass[`predicateClass.${entry.class}`] ?? 0) + 1;
  }

  return {
    'degree.max': max,
    'degree.mean': (2 * data.source.length) / data.nodeCount,
    'degree.isolatedNodes': isolated,
    'degree.nodesAtOrAboveHubThreshold': hubs,
    'degree.hubThreshold': hubDegree,
    ...histogram,
    ...perPredicate,
    ...perClass,
  };
}

/** Out- and in-neighbour count of a node. */
export function graphDegree(data: GraphDatasetData, node: number): number {
  let degree = 0;

  for (let index = 0; index < data.source.length; index += 1) {
    if (data.source[index] === node) degree += 1;

    if (data.target[index] === node) degree += 1;
  }

  return degree;
}

/** Structural invariants of DS-G data. Returns issues; empty means valid. */
export function validateGraphDataset(data: GraphDatasetData): string[] {
  const issues: string[] = [];
  const edges = data.source.length;

  if (
    data.target.length !== edges ||
    data.predicate.length !== edges ||
    data.validFromDay.length !== edges ||
    data.validToDay.length !== edges
  ) {
    return ['edge arrays have inconsistent lengths'];
  }

  for (let index = 0; index < edges; index += 1) {
    const from = defined(data.source[index]);
    const to = defined(data.target[index]);

    if (from >= data.nodeCount || to >= data.nodeCount) {
      issues.push(`edge ${index}: endpoint out of range`);
    }

    if (from === to) {
      issues.push(`edge ${index}: self-loop`);
    }

    if (defined(data.predicate[index]) >= data.predicates.length) {
      issues.push(`edge ${index}: predicate index out of range`);
    }

    const start = defined(data.validFromDay[index]);
    const end = defined(data.validToDay[index]);

    if (start === GRAPH_NO_TIME && end !== GRAPH_NO_TIME) {
      issues.push(`edge ${index}: valid-to without valid-from`);
    }

    if (start !== GRAPH_NO_TIME && end !== GRAPH_NO_TIME && end <= start) {
      issues.push(`edge ${index}: empty valid interval`);
    }

    if (issues.length >= 20) break;
  }

  return issues;
}
