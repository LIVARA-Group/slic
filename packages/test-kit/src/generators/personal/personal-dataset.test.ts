import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import { invalid } from '../../testing/invalid.js';
import {
  calculatePersonalDatasetChecksum,
  generatePersonalDataset,
  MAX_PERSONAL_RECORD_COUNT,
  PERSONAL_DATASET_GENERATOR_VERSION,
  PERSONAL_NOTE_BYTES,
  type PersonalDatasetData,
  planPersonalDataset,
  renderBody,
  renderRevisionContent,
} from './personal-dataset.js';
import { validatePersonalDataset } from './validate-personal-dataset.js';

const SEED = 20261115; // seed used in the POC-01 reproducibility instructions

describe('planPersonalDataset (documented sizes and mix)', () => {
  it.each([
    [
      'S',
      1_000,
      { notes: 400, entities: 250, relations: 250, sources: 25, observations: 25, claims: 50 },
    ],
    [
      'M',
      10_000,
      {
        notes: 4_000,
        entities: 2_500,
        relations: 2_500,
        sources: 250,
        observations: 250,
        claims: 500,
      },
    ],
    [
      'L',
      100_000,
      {
        notes: 40_000,
        entities: 25_000,
        relations: 25_000,
        sources: 2_500,
        observations: 2_500,
        claims: 5_000,
      },
    ],
  ])('%s = %i objects split 40/25/25/5/5', (_name, total, expected) => {
    expect(planPersonalDataset(total)).toEqual(expected);
  });

  it('always sums to the requested total and keeps every kind non-empty', () => {
    for (let total = 20; total <= 400; total += 1) {
      const plan = planPersonalDataset(total);

      expect(Object.values(plan).reduce((sum, count) => sum + count, 0)).toBe(total);
      expect(plan.notes).toBeGreaterThan(0);
      expect(plan.entities).toBeGreaterThanOrEqual(2);
      expect(plan.sources).toBeGreaterThan(0);
      expect(plan.claims).toBeGreaterThan(0);
    }
  });

  it('rejects counts outside the supported range', () => {
    expect(() => planPersonalDataset(19)).toThrow(RangeError);
    expect(() => planPersonalDataset(MAX_PERSONAL_RECORD_COUNT + 1)).toThrow(RangeError);
    expect(() => planPersonalDataset(100.5)).toThrow(RangeError);
    expect(() => planPersonalDataset(Number.NaN)).toThrow(RangeError);
    expect(() => planPersonalDataset(100, 1.5)).toThrow(RangeError);
  });
});

describe('generatePersonalDataset', () => {
  const small = generatePersonalDataset({ seed: SEED, size: 'S' });
  const medium = generatePersonalDataset({ seed: SEED, size: 'M' });

  it.each([
    ['S', small, 1_000],
    ['M', medium, 10_000],
  ])(
    '%s has exactly the documented number of objects in the documented mix',
    (_name, dataset, total) => {
      const { recordCounts } = dataset.manifest;
      const { data } = dataset;

      expect(recordCounts.objects).toBe(total);
      expect(recordCounts.notes).toBe(data.notes.length);
      expect(recordCounts.notes).toBe(total * 0.4);
      expect(recordCounts.entities).toBe(total * 0.25);
      expect(recordCounts.relations).toBe(total * 0.25);
      expect((recordCounts.sources ?? 0) + (recordCounts.observations ?? 0)).toBe(total * 0.05);
      expect(recordCounts.claims).toBe(total * 0.05);
      expect(dataset.manifest.distribution['ratio.notes']).toBeCloseTo(0.4, 12);
    },
  );

  it('keeps every note body within 0.5-20 KiB, and exactly as long as declared', () => {
    for (const note of medium.data.notes) {
      const bytes = Buffer.byteLength(note.content, 'utf8');

      expect(bytes).toBe(note.contentBytes);
      expect(bytes).toBeGreaterThanOrEqual(PERSONAL_NOTE_BYTES.min);
      expect(bytes).toBeLessThanOrEqual(PERSONAL_NOTE_BYTES.max);
    }

    expect(medium.manifest.distribution['note.bytes.min']).toBeLessThan(1_500);
    expect(medium.manifest.distribution['note.bytes.max']).toBeGreaterThan(19_000);
    expect(medium.manifest.distribution['note.bytes.mean']).toBeGreaterThan(9_500);
    expect(medium.manifest.distribution['note.bytes.mean']).toBeLessThan(11_000);
  });

  it('draws 1-30 revisions per note following a Zipf distribution', () => {
    const counts = new Map<number, number>();

    for (const note of medium.data.notes) {
      expect(note.revisionCount).toBeGreaterThanOrEqual(1);
      expect(note.revisionCount).toBeLessThanOrEqual(30);
      counts.set(note.revisionCount, (counts.get(note.revisionCount) ?? 0) + 1);
    }

    const harmonic = Array.from({ length: 30 }, (_, index) => 1 / (index + 1)).reduce(
      (a, b) => a + b,
      0,
    );
    const notes = medium.data.notes.length;

    // P(k) = (1/k) / H30 for exponent 1; four-sigma-wide tolerance at 4000 notes.
    expect((counts.get(1) ?? 0) / notes).toBeGreaterThan(1 / harmonic - 0.03);
    expect((counts.get(1) ?? 0) / notes).toBeLessThan(1 / harmonic + 0.03);
    expect((counts.get(2) ?? 0) / notes).toBeGreaterThan(1 / 2 / harmonic - 0.03);
    expect((counts.get(2) ?? 0) / notes).toBeLessThan(1 / 2 / harmonic + 0.03);

    // A heavy head and a long tail: monotone at coarse resolution.
    expect(counts.get(1) ?? 0).toBeGreaterThan(counts.get(2) ?? 0);
    expect(counts.get(2) ?? 0).toBeGreaterThan(counts.get(4) ?? 0);
    expect(counts.get(4) ?? 0).toBeGreaterThan(counts.get(8) ?? 0);
    expect(counts.get(8) ?? 0).toBeGreaterThan(counts.get(30) ?? 0);

    const mean = notes === 0 ? 0 : [...counts].reduce((sum, [k, c]) => sum + k * c, 0) / notes;

    expect(mean).toBeGreaterThan(30 / harmonic - 0.8);
    expect(mean).toBeLessThan(30 / harmonic + 0.8);
    expect(medium.manifest.recordCounts.revisions).toBe(medium.data.revisions.length);
  });

  it('supports a flatter revision distribution through the exponent', () => {
    const flat = generatePersonalDataset({
      seed: SEED,
      recordCount: 2_000,
      revisionZipfExponent: 0,
    });
    const mean =
      flat.data.notes.reduce((sum, note) => sum + note.revisionCount, 0) / flat.data.notes.length;

    expect(mean).toBeGreaterThan(14);
    expect(mean).toBeLessThan(17);
  });

  it('produces referentially valid data using only documented enumerations', () => {
    expect(validatePersonalDataset(small.data)).toEqual([]);
    expect(validatePersonalDataset(medium.data)).toEqual([]);
  });

  it('covers every documented enumeration at medium scale', () => {
    const { distribution } = medium.manifest;

    for (const type of [
      'person',
      'organization',
      'asset',
      'location',
      'account',
      'wallet',
      'document',
      'dataset',
      'concept',
      'other',
    ]) {
      expect(distribution[`entity.${type}`]).toBeGreaterThan(0);
    }

    for (const origin of ['human', 'ai_proposal_accepted', 'import', 'derived_rule']) {
      expect(distribution[`claim.origin.${origin}`]).toBeGreaterThan(0);
    }

    expect(medium.data.claims.some((claim) => claim.evidenceIds.length === 0)).toBe(true);
    expect(medium.data.claims.some((claim) => claim.evidenceIds.length > 0)).toBe(true);
    expect(
      new Set(medium.data.relations.map((relation) => relation.predicateClass)).size,
    ).toBeGreaterThanOrEqual(6);
  });

  it('renders revision bodies reproducibly from their descriptors', () => {
    const note = small.data.notes[0];
    const revisions = small.data.revisions.filter((revision) => revision.noteId === note?.id);
    const head = revisions[revisions.length - 1];

    if (!note || !head) {
      throw new Error('fixture has no note or revisions');
    }

    expect(renderRevisionContent(head)).toBe(note.content);

    for (const revision of revisions) {
      expect(Buffer.byteLength(renderRevisionContent(revision))).toBe(revision.bodyBytes);
    }
  });

  describe('determinism', () => {
    it('same seed and configuration produce identical data and manifest', () => {
      const again = generatePersonalDataset({ seed: SEED, size: 'S' });

      expect(again.data).toEqual(small.data);
      expect(again.manifest).toEqual(small.manifest);
    });

    it('size S and recordCount 1000 are the same dataset apart from the recorded size', () => {
      const byCount = generatePersonalDataset({ seed: SEED, recordCount: 1_000 });

      expect(byCount.data).toEqual(small.data);
    });

    it('different seeds produce different data and checksums', () => {
      const other = generatePersonalDataset({ seed: SEED + 1, size: 'S' });

      expect(other.data).not.toEqual(small.data);
      expect(other.manifest.metadata.checksum).not.toBe(small.manifest.metadata.checksum);
    });

    it('different configuration changes the checksum even for the same seed', () => {
      const other = generatePersonalDataset({ seed: SEED, size: 'S', revisionZipfExponent: 2 });

      expect(other.manifest.metadata.checksum).not.toBe(small.manifest.metadata.checksum);
    });

    it('record kinds use independent random streams', () => {
      const other = generatePersonalDataset({ seed: SEED, size: 'S', revisionZipfExponent: 2 });

      expect(other.data.entities).toEqual(small.data.entities);
      expect(other.data.relations).toEqual(small.data.relations);
      expect(other.data.claims).toEqual(small.data.claims);
      expect(other.data.notes).not.toEqual(small.data.notes);
    });

    it('same data gives the same checksum and any edit gives a different one', () => {
      const { parameters, metadata } = small.manifest;

      expect(calculatePersonalDatasetChecksum(SEED, parameters, small.data)).toBe(
        metadata.checksum,
      );

      const edits: Array<(data: PersonalDatasetData) => PersonalDatasetData> = [
        (data) => ({
          ...data,
          notes: data.notes.map((note, i) =>
            i === 0 ? { ...note, content: `${note.content}x` } : note,
          ),
        }),
        (data) => ({ ...data, relations: data.relations.slice(1) }),
        (data) => ({ ...data, entities: [...data.entities].reverse() }),
        (data) => ({
          ...data,
          claims: data.claims.map((c, i) => (i === 0 ? { ...c, assessment: 'rejected' } : c)),
        }),
        (data) => ({ ...data, revisions: data.revisions.slice(0, -1) }),
      ];

      for (const edit of edits) {
        expect(calculatePersonalDatasetChecksum(SEED, parameters, edit(small.data))).not.toBe(
          metadata.checksum,
        );
      }
    });

    it('is stable across insertion order of object keys', () => {
      const reordered: PersonalDatasetData = {
        ...small.data,
        entities: small.data.entities.map((entity) =>
          invalid(Object.fromEntries(Object.entries(entity).reverse())),
        ),
      };

      expect(calculatePersonalDatasetChecksum(SEED, small.manifest.parameters, reordered)).toBe(
        small.manifest.metadata.checksum,
      );
    });
  });

  it('emits a valid manifest that records parameters, generator version and limitations', () => {
    expect(validateDatasetManifest(small.manifest)).toEqual([]);
    expect(small.manifest.metadata.family).toBe('DS-P');
    expect(small.manifest.metadata.seed).toBe(SEED);
    expect(small.manifest.metadata.generatorVersion).toBe(PERSONAL_DATASET_GENERATOR_VERSION);
    expect(small.manifest.parameters).toMatchObject({
      size: 'S',
      recordCount: 1_000,
      revisionZipfExponent: 1,
    });
    expect(small.manifest.limitations.length).toBeGreaterThan(0);
  });

  describe('rejects invalid configuration', () => {
    it.each([
      ['neither size nor recordCount', { seed: 1 }, TypeError],
      ['both size and recordCount', { seed: 1, size: 'S' as const, recordCount: 100 }, TypeError],
      ['unknown size', { seed: 1, size: invalid('XL') }, RangeError],
      ['too few records', { seed: 1, recordCount: 10 }, RangeError],
      ['too many records', { seed: 1, recordCount: 2_000_000 }, RangeError],
      ['fractional records', { seed: 1, recordCount: 100.5 }, RangeError],
      ['negative exponent', { seed: 1, size: 'S' as const, revisionZipfExponent: -1 }, RangeError],
      [
        'NaN exponent',
        { seed: 1, size: 'S' as const, revisionZipfExponent: Number.NaN },
        RangeError,
      ],
      ['sourceShare above 1', { seed: 1, size: 'S' as const, sourceShare: 2 }, RangeError],
      ['negative seed', { seed: -1, size: 'S' as const }, RangeError],
      ['fractional seed', { seed: 1.5, size: 'S' as const }, TypeError],
    ])('%s', (_name, options, error) => {
      expect(() => generatePersonalDataset(options)).toThrow(error);
    });
  });
});

describe('validatePersonalDataset', () => {
  const base = generatePersonalDataset({ seed: 3, recordCount: 200 }).data;

  it('detects dangling references and invalid values', () => {
    const [relation] = base.relations;
    const [claim] = base.claims;
    const [note] = base.notes;

    expect(relation && claim && note).toBeTruthy();

    const broken: PersonalDatasetData = {
      ...base,
      relations: [{ ...defined(relation), targetId: 'entity_missing' }, ...base.relations.slice(1)],
      claims: [
        {
          ...defined(claim),
          subjectId: 'entity_missing',
          evidenceIds: ['observation_missing'],
        },
        ...base.claims.slice(1),
      ],
      notes: [{ ...defined(note), content: 'short', contentBytes: 5 }, ...base.notes.slice(1)],
      revisions: base.revisions.slice(1),
    };
    const issues = validatePersonalDataset(broken).join('\n');

    expect(issues).toMatch(/endpoint does not resolve/);
    expect(issues).toMatch(/subject does not exist/);
    expect(issues).toMatch(/evidence observation_missing does not exist/);
    expect(issues).toMatch(/outside documented range/);
    expect(issues).toMatch(/revisions, expected/);
  });

  it('detects duplicate ids and self-relations', () => {
    const [relation] = base.relations;
    const issues = validatePersonalDataset({
      ...base,
      relations: [...base.relations, { ...defined(relation), targetId: relation?.sourceId ?? '' }],
    }).join('\n');

    expect(issues).toMatch(/duplicate relations id/);
    expect(issues).toMatch(/self-relation/);
  });
});

describe('renderBody', () => {
  it('is deterministic and exactly as long as requested', () => {
    for (const bytes of [1, 2, 511, 512, 20_480]) {
      expect(Buffer.byteLength(renderBody(9, bytes))).toBe(bytes);
    }

    expect(renderBody(9, 1_000)).toBe(renderBody(9, 1_000));
    expect(renderBody(9, 1_000)).not.toBe(renderBody(10, 1_000));
    expect(() => renderBody(9, 0)).toThrow(RangeError);
  });
});
