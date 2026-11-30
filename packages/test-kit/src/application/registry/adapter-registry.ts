import type { DatasetFamily, GeneratedDataset } from '../../core/dataset/dataset.js';
import type { POCOperationMix } from '../../core/results/poc-result.js';
import type { PocBenchmarkRun } from '../poc/run-poc-workflow.js';

/** The documented POC register: `POC-01` .. `POC-10`. */
export const POC_IDS = [
  'POC-01',
  'POC-02',
  'POC-03',
  'POC-04',
  'POC-05',
  'POC-06',
  'POC-07',
  'POC-08',
  'POC-09',
  'POC-10',
] as const;
export type PocId = (typeof POC_IDS)[number];

export function isPocId(value: string): value is PocId {
  return (POC_IDS as readonly string[]).includes(value);
}

/** Accepts `poc01`, `poc-01` and `POC-01`; returns the canonical `POC-01`, or null. */
export function normalizePocId(value: string): PocId | null {
  const match = /^poc-?(\d{2})$/i.exec(value.trim());
  const candidate = match ? `POC-${match[1]}` : null;

  return candidate !== null && isPocId(candidate) ? candidate : null;
}

export interface PocAdapterContext {
  dataset: GeneratedDataset<unknown>;
  /** Adapter-specific options from the command line, restricted to `optionNames`. */
  options: Readonly<Record<string, string>>;
}

export interface PocAdapterSession {
  scenario: string;
  operationMix: POCOperationMix;
  runs: PocBenchmarkRun[];
  /** Release resources (close databases, delete temp files). Always called, even after failures. */
  dispose?: () => void | Promise<void>;
}

/**
 * A candidate implementation for one POC, supplied by that POC's work package
 * (WP-011..WP-020). WP-010 ships the contract and the registry, never an
 * adapter: no adapter, no result.
 *
 * An adapter must throw when it cannot run. It must never return a session
 * that produces made-up measurements.
 */
export interface PocAdapter {
  pocId: PocId;
  /** Candidate identity recorded in results, for example `idb-raw`. */
  candidate: string;
  description: string;
  /** Dataset families the adapter can consume. */
  datasetFamilies: readonly DatasetFamily[];
  /** Command-line options (without leading dashes) the adapter understands. */
  optionNames: readonly string[];
  prepare(context: PocAdapterContext): PocAdapterSession | Promise<PocAdapterSession>;
}

export class AdapterRegistry {
  private readonly adapters = new Map<string, PocAdapter>();

  register(adapter: PocAdapter): this {
    if (!isPocId(adapter.pocId)) {
      throw new RangeError(`Unknown POC id: ${String(adapter.pocId)}`);
    }

    if (!adapter.candidate.trim()) {
      throw new RangeError('Adapter candidate must not be empty');
    }

    if (adapter.datasetFamilies.length === 0) {
      throw new RangeError('Adapter must declare at least one dataset family');
    }

    const key = `${adapter.pocId}/${adapter.candidate}`;

    if (this.adapters.has(key)) {
      throw new Error(`Adapter already registered: ${key}`);
    }

    this.adapters.set(key, adapter);

    return this;
  }

  find(pocId: string, candidate: string): PocAdapter | undefined {
    return this.adapters.get(`${pocId}/${candidate}`);
  }

  list(pocId?: string): PocAdapter[] {
    return [...this.adapters.values()]
      .filter((adapter) => pocId === undefined || adapter.pocId === pocId)
      .sort((a, b) => `${a.pocId}/${a.candidate}`.localeCompare(`${b.pocId}/${b.candidate}`));
  }
}

/** Empty by design in WP-010; later work packages register their adapters here. */
export function createAdapterRegistry(): AdapterRegistry {
  return new AdapterRegistry();
}
