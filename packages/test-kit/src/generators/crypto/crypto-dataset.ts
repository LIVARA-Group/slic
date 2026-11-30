import type { JsonValue } from '../../core/dataset/canonical-json.js';
import { DatasetChecksum } from '../../core/dataset/checksum.js';
import { createDatasetManifest, type GeneratedDataset } from '../../core/dataset/dataset.js';
import { SeededRandom } from '../../core/random/seeded-random.js';
import { defined } from '../../core/util/defined.js';
import { contentChunks } from '../shared/content.js';
import { countBy, padId, prefixed } from '../shared/distribution.js';

export const CRYPTO_DATASET_GENERATOR_VERSION = '1.0.0';

const KIB = 1024;
const MIB = 1024 * KIB;

/** POC-08: objects of 1 KB, 100 KB, 10 MB and 100 MB. */
export const CRYPTO_OBJECT_SIZES = [KIB, 100 * KIB, 10 * MIB, 100 * MIB] as const;
/** POC-08: 10^6 simulated encryptions for nonce-collision testing. */
export const CRYPTO_ENCRYPTION_COUNT = 1_000_000;
/** POC-08: simulated device sets of 2-5 devices. */
export const CRYPTO_DEVICE_RANGE = { min: 2, max: 5 } as const;

export interface CryptoDatasetOptions {
  seed: number;
  objectSizes?: readonly number[];
  /** Objects per size class. Not fixed by the documentation. Default 2. */
  objectsPerSize?: number;
  encryptionCount?: number;
  /** Distinct objects (keys) the simulated encryptions are spread over. Default 1000. */
  simulatedObjectCount?: number;
  /** Initial devices, 2-5. Default 3. */
  deviceCount?: number;
  /** Add/revoke events after the initial set. Default 20. */
  deviceEventCount?: number;
}

export interface CryptoObject {
  id: string;
  sizeBytes: number;
  /** Plaintext is derived with {@link renderCryptoPlaintext}. */
  contentSeed: number;
}

export interface DeviceEvent {
  sequence: number;
  type: 'add' | 'revoke';
  deviceId: string;
  /** Key epoch in force after the event; it advances on every revocation. */
  epoch: number;
}

export interface CryptoDatasetData {
  objects: CryptoObject[];
  /** Workload: encryption i targets simulated object `encryptionTargets[i]`. */
  encryptionTargets: Uint32Array;
  simulatedObjectCount: number;
  deviceEvents: DeviceEvent[];
}

export function renderCryptoPlaintext(
  object: CryptoObject,
  chunkBytes?: number,
): Generator<Uint8Array> {
  return contentChunks(object.contentSeed, 'incompressible', object.sizeBytes, chunkBytes);
}

export function calculateCryptoDatasetChecksum(
  seed: number,
  parameters: Record<string, JsonValue>,
  data: CryptoDatasetData,
): string {
  return new DatasetChecksum({
    family: 'DS-C',
    seed,
    generatorVersion: CRYPTO_DATASET_GENERATOR_VERSION,
  })
    .addJson('parameters', parameters)
    .addJsonRecords('objects', data.objects)
    .addTypedArray('encryptionTargets', data.encryptionTargets)
    .addJsonRecords('deviceEvents', data.deviceEvents)
    .digest();
}

export function generateCryptoDataset(
  options: CryptoDatasetOptions,
): GeneratedDataset<CryptoDatasetData> {
  const objectSizes = [...(options.objectSizes ?? CRYPTO_OBJECT_SIZES)];
  const objectsPerSize = options.objectsPerSize ?? 2;
  const encryptionCount = options.encryptionCount ?? CRYPTO_ENCRYPTION_COUNT;
  const simulatedObjectCount = options.simulatedObjectCount ?? 1_000;
  const deviceCount = options.deviceCount ?? 3;
  const deviceEventCount = options.deviceEventCount ?? 20;

  if (
    objectSizes.length === 0 ||
    objectSizes.some((size) => !Number.isSafeInteger(size) || size < 1 || size > 1024 * MIB)
  ) {
    throw new RangeError('objectSizes must be non-empty integers in [1, 1 GiB]');
  }

  if (!Number.isSafeInteger(objectsPerSize) || objectsPerSize < 1 || objectsPerSize > 1_000) {
    throw new RangeError('objectsPerSize must be an integer in [1, 1000]');
  }

  if (
    !Number.isSafeInteger(encryptionCount) ||
    encryptionCount < 1 ||
    encryptionCount > 100_000_000
  ) {
    throw new RangeError('encryptionCount must be an integer in [1, 100000000]');
  }

  if (
    !Number.isSafeInteger(simulatedObjectCount) ||
    simulatedObjectCount < 1 ||
    simulatedObjectCount > 10_000_000
  ) {
    throw new RangeError('simulatedObjectCount must be an integer in [1, 10000000]');
  }

  if (
    !Number.isInteger(deviceCount) ||
    deviceCount < CRYPTO_DEVICE_RANGE.min ||
    deviceCount > CRYPTO_DEVICE_RANGE.max
  ) {
    throw new RangeError(
      `deviceCount must be an integer in [${CRYPTO_DEVICE_RANGE.min}, ${CRYPTO_DEVICE_RANGE.max}]`,
    );
  }

  if (
    !Number.isSafeInteger(deviceEventCount) ||
    deviceEventCount < 0 ||
    deviceEventCount > 10_000
  ) {
    throw new RangeError('deviceEventCount must be an integer in [0, 10000]');
  }

  const root = new SeededRandom(options.seed);
  const objectRandom = root.fork('objects');
  const objects: CryptoObject[] = objectSizes
    .flatMap((sizeBytes) =>
      Array.from({ length: objectsPerSize }, () => ({
        sizeBytes,
        contentSeed: objectRandom.nextUint32(),
      })),
    )
    .map((object, index) => ({ id: padId('cobj', index), ...object }));

  const workloadRandom = root.fork('workload');
  const encryptionTargets = new Uint32Array(encryptionCount);

  for (let i = 0; i < encryptionCount; i += 1) {
    encryptionTargets[i] = workloadRandom.integer(0, simulatedObjectCount - 1);
  }

  // Device lifecycle: the active set stays within 2-5 devices; revocation advances the key epoch.
  const deviceRandom = root.fork('devices');
  const deviceEvents: DeviceEvent[] = [];
  const active: string[] = [];
  let nextDevice = 0;
  let epoch = 0;

  const add = (): void => {
    const deviceId = padId('device', nextDevice);

    nextDevice += 1;
    active.push(deviceId);
    deviceEvents.push({ sequence: deviceEvents.length, type: 'add', deviceId, epoch });
  };

  for (let i = 0; i < deviceCount; i += 1) add();

  for (let i = 0; i < deviceEventCount; i += 1) {
    const canAdd = active.length < CRYPTO_DEVICE_RANGE.max;
    const canRevoke = active.length > CRYPTO_DEVICE_RANGE.min;

    if (canAdd && (!canRevoke || deviceRandom.chance(0.5))) {
      add();
    } else {
      const [revoked] = active.splice(deviceRandom.integer(0, active.length - 1), 1);

      epoch += 1;
      deviceEvents.push({
        sequence: deviceEvents.length,
        type: 'revoke',
        deviceId: defined(revoked),
        epoch,
      });
    }
  }

  const data: CryptoDatasetData = {
    objects,
    encryptionTargets,
    simulatedObjectCount,
    deviceEvents,
  };
  const parameters: Record<string, JsonValue> = {
    objectSizes,
    objectsPerSize,
    encryptionCount,
    simulatedObjectCount,
    deviceCount,
    deviceEventCount,
    targetDistribution: 'uniform',
  };
  const perTarget = new Uint32Array(simulatedObjectCount);

  for (const target of encryptionTargets) perTarget[target] = defined(perTarget[target]) + 1;

  return {
    data,
    manifest: createDatasetManifest({
      family: 'DS-C',
      seed: options.seed,
      generatorVersion: CRYPTO_DATASET_GENERATOR_VERSION,
      checksum: calculateCryptoDatasetChecksum(options.seed, parameters, data),
      parameters,
      recordCounts: {
        objects: objects.length,
        encryptions: encryptionCount,
        deviceEvents: deviceEvents.length,
      },
      distribution: {
        'workload.maxEncryptionsPerObject': Math.max(...perTarget),
        'workload.minEncryptionsPerObject': Math.min(...perTarget),
        'devices.finalEpoch': epoch,
        'devices.finalActive': active.length,
        ...prefixed(
          'deviceEvent',
          countBy(deviceEvents, (event) => event.type),
        ),
      },
      limitations: [
        'Provides workloads and plaintext only: no key material, nonces, ciphertexts or known-answer vectors. Nonce strategy and KATs belong to the POC-08 candidate and to published standards.',
        'The 10^6 "simulated encryptions" are a workload (which object each targets), distributed uniformly; the documentation does not fix the distribution.',
        'Device events are not interleaved with the encryption workload; the pair is not a joint timeline.',
        'Objects per size class and the number of device events are parameters, not documented values.',
        'Plaintext is incompressible pseudo-random bytes, derived on demand.',
      ],
    }),
  };
}

/** Structural invariants of DS-C data. Returns issues; empty means valid. */
export function validateCryptoDataset(data: CryptoDatasetData): string[] {
  const issues: string[] = [];
  const active = new Set<string>();
  const seen = new Set<string>();
  let epoch = 0;

  for (const [index, event] of data.deviceEvents.entries()) {
    if (event.sequence !== index) issues.push(`event ${index}: sequence is not contiguous`);

    if (event.type === 'add') {
      if (seen.has(event.deviceId)) issues.push(`${event.deviceId}: device id reused`);

      seen.add(event.deviceId);
      active.add(event.deviceId);
    } else {
      if (!active.delete(event.deviceId))
        issues.push(`${event.deviceId}: revoked while not active`);

      epoch += 1;
    }

    if (event.epoch !== epoch)
      issues.push(`event ${index}: epoch ${event.epoch}, expected ${epoch}`);

    if (index >= 1 && active.size > CRYPTO_DEVICE_RANGE.max)
      issues.push(`event ${index}: more than 5 active devices`);

    if (event.type === 'revoke' && active.size < CRYPTO_DEVICE_RANGE.min)
      issues.push(`event ${index}: fewer than 2 active devices`);
  }

  for (const target of data.encryptionTargets) {
    if (target >= data.simulatedObjectCount) {
      issues.push('encryption target out of range');
      break;
    }
  }

  return issues;
}
