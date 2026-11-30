import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import {
  CRYPTO_ENCRYPTION_COUNT,
  CRYPTO_OBJECT_SIZES,
  type CryptoDatasetData,
  calculateCryptoDatasetChecksum,
  generateCryptoDataset,
  renderCryptoPlaintext,
  validateCryptoDataset,
} from './crypto-dataset.js';

const SEED = 20261115;
const options = {
  seed: SEED,
  encryptionCount: 20_000,
  simulatedObjectCount: 100,
  deviceEventCount: 60,
};
const dataset = generateCryptoDataset(options);

describe('generateCryptoDataset', () => {
  it('uses the documented object sizes and the documented 10^6 simulated encryptions by default', () => {
    const full = generateCryptoDataset({ seed: SEED });

    expect(CRYPTO_ENCRYPTION_COUNT).toBe(1_000_000);
    expect(full.data.encryptionTargets).toHaveLength(1_000_000);
    expect(full.manifest.recordCounts.encryptions).toBe(1_000_000);
    expect([...new Set(full.data.objects.map((object) => object.sizeBytes))]).toEqual([
      ...CRYPTO_OBJECT_SIZES,
    ]);
    expect(CRYPTO_OBJECT_SIZES).toEqual([1_024, 102_400, 10_485_760, 104_857_600]);
    expect(validateCryptoDataset(full.data)).toEqual([]);
  });

  it('spreads the workload over simulated objects, all in range', () => {
    expect(dataset.data.encryptionTargets).toHaveLength(20_000);
    expect(Math.max(...dataset.data.encryptionTargets)).toBeLessThan(100);
    expect(dataset.manifest.distribution['workload.minEncryptionsPerObject']).toBeGreaterThan(100);
    expect(dataset.manifest.distribution['workload.maxEncryptionsPerObject']).toBeLessThan(300);
  });

  it('keeps the device set within 2-5 and advances the key epoch exactly on revocation', () => {
    expect(validateCryptoDataset(dataset.data)).toEqual([]);

    const events = dataset.data.deviceEvents;
    const revocations = events.filter((event) => event.type === 'revoke');

    expect(events).toHaveLength(3 + 60);
    expect(revocations.length).toBeGreaterThan(5);
    expect(events.filter((event) => event.type === 'add').length).toBeGreaterThan(3);
    expect(events[events.length - 1]?.epoch).toBe(revocations.length);

    let active = 0;
    const activeAfter = events.map((event) => {
      active += event.type === 'add' ? 1 : -1;

      return active;
    });

    expect(Math.max(...activeAfter)).toBeLessThanOrEqual(5);
    // The 2-5 bound applies once the initial device set is complete.
    expect(Math.min(...activeAfter.slice(2))).toBeGreaterThanOrEqual(2);
  });

  it('detects lifecycle violations', () => {
    const base = dataset.data;
    const bad = (events: CryptoDatasetData['deviceEvents']): string =>
      validateCryptoDataset({ ...base, deviceEvents: events }).join('\n');

    expect(bad([{ sequence: 0, type: 'revoke', deviceId: 'x', epoch: 1 }])).toMatch(
      /revoked while not active/,
    );
    expect(
      bad([
        { sequence: 0, type: 'add', deviceId: 'a', epoch: 0 },
        { sequence: 1, type: 'add', deviceId: 'a', epoch: 0 },
      ]),
    ).toMatch(/reused/);
    expect(bad([{ sequence: 5, type: 'add', deviceId: 'a', epoch: 0 }])).toMatch(/sequence/);
    expect(
      validateCryptoDataset({
        ...base,
        encryptionTargets: Uint32Array.of(base.simulatedObjectCount),
      }).join(),
    ).toMatch(/out of range/);
  });

  it('renders reproducible plaintext of the declared size', () => {
    const object = dataset.data.objects[0];

    if (!object) {
      throw new Error('fixture has no objects');
    }

    const bytes = Buffer.concat([...renderCryptoPlaintext(object)]);

    expect(bytes.length).toBe(object.sizeBytes);
    expect(Buffer.concat([...renderCryptoPlaintext(object, 100)])).toEqual(bytes);
  });

  describe('determinism', () => {
    it('same seed and configuration give identical data and manifest', () => {
      const again = generateCryptoDataset(options);

      expect(again.data).toEqual(dataset.data);
      expect(again.manifest).toEqual(dataset.manifest);
    });

    it('different seed or configuration changes the checksum', () => {
      for (const other of [
        { ...options, seed: SEED + 1 },
        { ...options, deviceCount: 4 },
        { ...options, encryptionCount: 20_001 },
      ]) {
        expect(generateCryptoDataset(other).manifest.metadata.checksum).not.toBe(
          dataset.manifest.metadata.checksum,
        );
      }
    });

    it('any change to the workload, objects or events changes the checksum', () => {
      const { parameters, metadata } = dataset.manifest;

      expect(calculateCryptoDatasetChecksum(SEED, parameters, dataset.data)).toBe(
        metadata.checksum,
      );

      const targets = Uint32Array.from(dataset.data.encryptionTargets);

      targets[10] = (defined(targets[10]) + 1) % 100;

      for (const edit of [
        { ...dataset.data, encryptionTargets: targets },
        { ...dataset.data, objects: dataset.data.objects.slice(1) },
        { ...dataset.data, deviceEvents: dataset.data.deviceEvents.slice(1) },
      ]) {
        expect(calculateCryptoDatasetChecksum(SEED, parameters, edit)).not.toBe(metadata.checksum);
      }
    });
  });

  it('emits a valid manifest that states what it does not contain', () => {
    expect(validateDatasetManifest(dataset.manifest)).toEqual([]);
    expect(dataset.manifest.limitations.join(' ')).toMatch(/no key material/);
  });

  describe('rejects invalid configuration', () => {
    it.each([
      ['one device', { seed: 1, deviceCount: 1 }],
      ['six devices', { seed: 1, deviceCount: 6 }],
      ['no objects per size', { seed: 1, objectsPerSize: 0 }],
      ['empty sizes', { seed: 1, objectSizes: [] }],
      ['zero-size object', { seed: 1, objectSizes: [0] }],
      ['zero encryptions', { seed: 1, encryptionCount: 0 }],
      ['zero simulated objects', { seed: 1, simulatedObjectCount: 0 }],
      ['negative events', { seed: 1, deviceEventCount: -1 }],
      ['invalid seed', { seed: 1.5 }],
    ])('%s', (_name, bad) => {
      expect(() => generateCryptoDataset(bad)).toThrow(/must be|Seed must/);
    });
  });
});
