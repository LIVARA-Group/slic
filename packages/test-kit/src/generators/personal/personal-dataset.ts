import { createHash } from 'node:crypto';
import type { JsonValue } from '../../core/dataset/canonical-json.js';
import { DatasetChecksum } from '../../core/dataset/checksum.js';
import { createDatasetManifest, type GeneratedDataset } from '../../core/dataset/dataset.js';
import { SeededRandom } from '../../core/random/seeded-random.js';
import { defined } from '../../core/util/defined.js';
import {
  apportion,
  capitalize,
  countBy,
  padId,
  prefixed,
  pseudoWord,
  summarize,
  ZipfSampler,
} from '../shared/distribution.js';
import { SYNTHETIC_PREDICATE_WEIGHTS, SYNTHETIC_PREDICATES } from '../shared/predicates.js';

/** Version 2.0.0: spec-conformant mix (adds sources, observations, claims, revisions); see README. */
export const PERSONAL_DATASET_GENERATOR_VERSION = '2.0.0';

/** POC-01: DS-P-S 1k, DS-P-M 10k, DS-P-L 100k objects. */
export const PERSONAL_DATASET_SIZES = { S: 1_000, M: 10_000, L: 100_000 } as const;
export type PersonalDatasetSize = keyof typeof PERSONAL_DATASET_SIZES;

/** POC-01: 40% notes, 25% entities, 25% relations, 5% sources/observations, 5% claims. */
export const PERSONAL_DATASET_MIX = {
  notes: 0.4,
  entities: 0.25,
  relations: 0.25,
  sourcesAndObservations: 0.05,
  claims: 0.05,
} as const;

/** POC-01: note content 0.5-20 KB (interpreted as KiB; see open decisions). */
export const PERSONAL_NOTE_BYTES = { min: 512, max: 20 * 1024 } as const;

/** POC-01: 1-30 revisions per note, Zipf-distributed. */
export const PERSONAL_REVISION_COUNT = { min: 1, max: 30 } as const;

export const MIN_PERSONAL_RECORD_COUNT = 20;
export const MAX_PERSONAL_RECORD_COUNT = 1_000_000;

// Enumerations below are the documented ones (Appendix B §3).
export const ENTITY_TYPES = [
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
] as const;
export const CLAIM_ORIGINS = ['human', 'ai_proposal_accepted', 'import', 'derived_rule'] as const;
export const CLAIM_ASSESSMENTS = [
  'unassessed',
  'supported',
  'disputed',
  'rejected',
  'superseded',
] as const;
export const REVIEW_STATUSES = ['none', 'pending', 'accepted', 'edited', 'rejected'] as const;
export const LOCATOR_KINDS = [
  'text_span',
  'pdf_page_box',
  'timecode',
  'json_pointer',
  'dom_selector',
  'table_cell',
] as const;

export type EntityType = (typeof ENTITY_TYPES)[number];
export type ClaimOrigin = (typeof CLAIM_ORIGINS)[number];
export type ClaimAssessment = (typeof CLAIM_ASSESSMENTS)[number];
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type LocatorKind = (typeof LOCATOR_KINDS)[number];

export interface PersonalNote {
  id: string;
  title: string;
  /** Markdown-style ASCII text; its UTF-8 byte length equals `contentBytes`. */
  content: string;
  contentBytes: number;
  contentSeed: number;
  createdAt: string;
  revisionCount: number;
}

/** Revision descriptor. The body is derived on demand via {@link renderRevisionContent}. */
export interface PersonalRevision {
  id: string;
  noteId: string;
  /** Contiguous 1..revisionCount. */
  revision: number;
  txFrom: string;
  /** null for the head revision. */
  txTo: string | null;
  bodyBytes: number;
  contentSeed: number;
}

export interface PersonalEntity {
  id: string;
  type: EntityType;
  label: string;
  aliases: string[];
  createdAt: string;
}

export interface PersonalRelation {
  id: string;
  sourceId: string;
  targetId: string;
  predicate: string;
  predicateClass: string;
  createdAt: string;
}

export interface PersonalSourceArtifact {
  id: string;
  mediaType: string;
  /** Synthetic digest; there are no bytes behind it. */
  sha256: string;
  lengthBytes: number;
  acquiredAt: string;
  collector: string;
}

export interface PersonalObservation {
  id: string;
  sourceId: string;
  locator: { kind: LocatorKind; value: string };
  text: string;
  recordedAt: string;
}

export interface PersonalClaim {
  id: string;
  subjectId: string;
  statement: string;
  origin: ClaimOrigin;
  assessment: ClaimAssessment;
  reviewStatus: ReviewStatus;
  /** Observation ids; may be empty (absence of evidence is representable). */
  evidenceIds: string[];
  createdAt: string;
}

export interface PersonalDatasetData {
  notes: PersonalNote[];
  entities: PersonalEntity[];
  relations: PersonalRelation[];
  sources: PersonalSourceArtifact[];
  observations: PersonalObservation[];
  claims: PersonalClaim[];
  revisions: PersonalRevision[];
}

export interface PersonalDatasetOptions {
  seed: number;
  /** Documented preset. Exactly one of `size` and `recordCount` is required. */
  size?: PersonalDatasetSize;
  /** Total number of objects (notes + entities + relations + sources/observations + claims). */
  recordCount?: number;
  /** Zipf exponent of the revisions-per-note distribution. The documentation does not fix it. Default 1. */
  revisionZipfExponent?: number;
  /** Share of the "sources/observations" records that are source artifacts. Not fixed by the documentation. Default 0.5. */
  sourceShare?: number;
}

export interface PersonalDatasetPlan {
  notes: number;
  entities: number;
  relations: number;
  sources: number;
  observations: number;
  claims: number;
}

const BASE_TIME = Date.UTC(2026, 0, 1);
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const MEDIA_TYPES = ['application/pdf', 'text/html', 'text/plain', 'image/png', 'application/json'];
const COLLECTORS = ['collector-manual', 'collector-import', 'collector-clipper'];

const CLAIM_ORIGIN_WEIGHTS = [60, 5, 25, 10];
const CLAIM_ASSESSMENT_WEIGHTS = [50, 25, 10, 5, 10];
const REVIEW_STATUS_WEIGHTS = [60, 15, 15, 5, 5];

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/** Exact per-kind object counts for a total, following the documented mix. */
export function planPersonalDataset(recordCount: number, sourceShare = 0.5): PersonalDatasetPlan {
  if (
    !Number.isSafeInteger(recordCount) ||
    recordCount < MIN_PERSONAL_RECORD_COUNT ||
    recordCount > MAX_PERSONAL_RECORD_COUNT
  ) {
    throw new RangeError(
      `recordCount must be an integer in [${MIN_PERSONAL_RECORD_COUNT}, ${MAX_PERSONAL_RECORD_COUNT}]`,
    );
  }

  if (!(sourceShare >= 0 && sourceShare <= 1)) {
    throw new RangeError('sourceShare must be in [0, 1]');
  }

  const [notes = 0, entities = 0, relations = 0, sourcesAndObservations = 0, claims = 0] =
    apportion(recordCount, [
      PERSONAL_DATASET_MIX.notes,
      PERSONAL_DATASET_MIX.entities,
      PERSONAL_DATASET_MIX.relations,
      PERSONAL_DATASET_MIX.sourcesAndObservations,
      PERSONAL_DATASET_MIX.claims,
    ]);

  let sources = Math.round(sourcesAndObservations * sourceShare);

  // An observation must reference a source.
  if (sourcesAndObservations > 0 && sources === 0) {
    sources = 1;
  }

  return {
    notes,
    entities,
    relations,
    sources,
    observations: sourcesAndObservations - sources,
    claims,
  };
}

// -- deterministic text ------------------------------------------------------

const WORD_POOL: readonly string[] = (() => {
  const random = new SeededRandom(0x5eed);
  const words = new Set<string>();

  while (words.size < 512) {
    words.add(pseudoWord(random, random.integer(1, 4)));
  }

  return [...words];
})();

/**
 * Deterministic Markdown-style ASCII text of exactly `bytes` bytes. Used for
 * note content and for every revision body, so a revision body is reproducible
 * from its descriptor alone.
 */
export function renderBody(contentSeed: number, bytes: number): string {
  if (!Number.isSafeInteger(bytes) || bytes < 1) {
    throw new RangeError('bytes must be a positive integer');
  }

  const random = new SeededRandom(contentSeed);
  const parts: string[] = [];
  let length = 0;

  while (length < bytes) {
    let piece: string;
    const roll = random.next();

    if (roll < 0.04) {
      piece = `\n## ${capitalize(random.pick(WORD_POOL))} ${random.pick(WORD_POOL)}\n\n`;
    } else if (roll < 0.12) {
      piece = `- ${capitalize(random.pick(WORD_POOL))} ${random.pick(WORD_POOL)} ${random.pick(WORD_POOL)}\n`;
    } else if (roll < 0.2) {
      piece = '\n\n';
    } else {
      const words = Array.from({ length: random.integer(6, 14) }, () => random.pick(WORD_POOL));

      piece = `${capitalize(words.join(' '))}. `;
    }

    parts.push(piece);
    length += piece.length;
  }

  return `${parts.join('').slice(0, bytes - 1)}\n`;
}

export function renderRevisionContent(
  revision: Pick<PersonalRevision, 'contentSeed' | 'bodyBytes'>,
): string {
  return renderBody(revision.contentSeed, revision.bodyBytes);
}

// -- generation --------------------------------------------------------------

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function locatorFor(random: SeededRandom): { kind: LocatorKind; value: string } {
  const kind = random.pick(LOCATOR_KINDS);

  switch (kind) {
    case 'text_span': {
      const start = random.integer(0, 5_000);

      return { kind, value: `${start}-${start + random.integer(5, 200)}` };
    }
    case 'pdf_page_box':
      return {
        kind,
        value: `p${random.integer(1, 300)}:${random.integer(0, 500)},${random.integer(0, 700)},${random.integer(10, 200)},${random.integer(10, 100)}`,
      };
    case 'timecode':
      return {
        kind,
        value: `00:${String(random.integer(0, 59)).padStart(2, '0')}:${String(random.integer(0, 59)).padStart(2, '0')}.000`,
      };
    case 'json_pointer':
      return {
        kind,
        value: `/${pseudoWord(random, 2)}/${random.integer(0, 20)}/${pseudoWord(random, 2)}`,
      };
    case 'dom_selector':
      return {
        kind,
        value: `div.${pseudoWord(random, 2)} > p:nth-child(${random.integer(1, 12)})`,
      };
    case 'table_cell':
      return { kind, value: `R${random.integer(1, 200)}C${random.integer(1, 30)}` };
    default:
      throw new RangeError('Unknown locator kind');
  }
}

function entityLabel(random: SeededRandom): string {
  return `${capitalize(pseudoWord(random, random.integer(2, 4)))} ${capitalize(pseudoWord(random, random.integer(2, 4)))}`;
}

function aliasesFor(random: SeededRandom, label: string): string[] {
  const [first = label, second = ''] = label.split(' ');
  const candidates = [
    first,
    `${first.charAt(0)}. ${second}`,
    label.toUpperCase(),
    label.toLowerCase(),
  ];
  const count = random.integer(0, 3);
  const chosen = new Set<string>();

  while (chosen.size < count) {
    chosen.add(random.pick(candidates));
  }

  return [...chosen];
}

function validateOptions(options: PersonalDatasetOptions): PersonalDatasetPlan {
  const { size, recordCount } = options;

  if ((size === undefined) === (recordCount === undefined)) {
    throw new TypeError('Provide exactly one of size and recordCount');
  }

  let total: number;

  if (size !== undefined) {
    if (!Object.hasOwn(PERSONAL_DATASET_SIZES, size)) {
      throw new RangeError('size must be one of: S, M, L');
    }

    total = PERSONAL_DATASET_SIZES[size];
  } else {
    total = defined(recordCount);
  }

  const exponent = options.revisionZipfExponent ?? 1;

  if (!Number.isFinite(exponent) || exponent < 0) {
    throw new RangeError('revisionZipfExponent must be a finite non-negative number');
  }

  return planPersonalDataset(total, options.sourceShare ?? 0.5);
}

/** Checksum of DS-P data; the section order is part of the contract of generator version 2.0.0. */
export function calculatePersonalDatasetChecksum(
  seed: number,
  parameters: Record<string, JsonValue>,
  data: PersonalDatasetData,
): string {
  return new DatasetChecksum({
    family: 'DS-P',
    seed,
    generatorVersion: PERSONAL_DATASET_GENERATOR_VERSION,
  })
    .addJson('parameters', parameters)
    .addJsonRecords('notes', data.notes)
    .addJsonRecords('entities', data.entities)
    .addJsonRecords('relations', data.relations)
    .addJsonRecords('sources', data.sources)
    .addJsonRecords('observations', data.observations)
    .addJsonRecords('claims', data.claims)
    .addJsonRecords('revisions', data.revisions)
    .digest();
}

export function generatePersonalDataset(
  options: PersonalDatasetOptions,
): GeneratedDataset<PersonalDatasetData> {
  const plan = validateOptions(options);
  const exponent = options.revisionZipfExponent ?? 1;
  const sourceShare = options.sourceShare ?? 0.5;
  const root = new SeededRandom(options.seed);
  const zipf = new ZipfSampler(PERSONAL_REVISION_COUNT.min, PERSONAL_REVISION_COUNT.max, exponent);

  // Notes and their revisions.
  const noteRandom = root.fork('notes');
  const revisionRandom = root.fork('revisions');
  const notes: PersonalNote[] = [];
  const revisions: PersonalRevision[] = [];

  for (let index = 0; index < plan.notes; index += 1) {
    const id = padId('note', index);
    const bodyBytes = noteRandom.integer(PERSONAL_NOTE_BYTES.min, PERSONAL_NOTE_BYTES.max);
    const contentSeed = noteRandom.nextUint32();
    const createdMs = BASE_TIME + noteRandom.integer(0, YEAR_MS);
    const revisionCount = zipf.sample(revisionRandom);

    notes.push({
      id,
      title: `${capitalize(pseudoWord(noteRandom, 3))} ${pseudoWord(noteRandom, 2)} ${index + 1}`,
      content: renderBody(contentSeed, bodyBytes),
      contentBytes: bodyBytes,
      contentSeed,
      createdAt: iso(createdMs),
      revisionCount,
    });

    let txMs = createdMs;
    const times: number[] = [];

    for (let revision = 1; revision <= revisionCount; revision += 1) {
      times.push(txMs);
      txMs += revisionRandom.integer(60_000, 30 * 24 * 60 * 60 * 1000);
    }

    for (let revision = 1; revision <= revisionCount; revision += 1) {
      const isHead = revision === revisionCount;
      const next = times[revision];

      revisions.push({
        id: `${id}_rev_${String(revision).padStart(2, '0')}`,
        noteId: id,
        revision,
        txFrom: iso(times[revision - 1] ?? createdMs),
        txTo: isHead || next === undefined ? null : iso(next),
        bodyBytes: isHead
          ? bodyBytes
          : revisionRandom.integer(PERSONAL_NOTE_BYTES.min, PERSONAL_NOTE_BYTES.max),
        contentSeed: isHead ? contentSeed : revisionRandom.nextUint32(),
      });
    }
  }

  // Entities.
  const entityRandom = root.fork('entities');
  const entities: PersonalEntity[] = Array.from({ length: plan.entities }, (_, index) => {
    const label = entityLabel(entityRandom);

    return {
      id: padId('entity', index),
      type: entityRandom.pick(ENTITY_TYPES),
      label,
      aliases: aliasesFor(entityRandom, label),
      createdAt: iso(BASE_TIME + entityRandom.integer(0, YEAR_MS)),
    };
  });

  // Relations (endpoints are entities; see open decisions).
  const relationRandom = root.fork('relations');
  const relations: PersonalRelation[] = Array.from({ length: plan.relations }, (_, index) => {
    const sourceIndex = relationRandom.integer(0, plan.entities - 1);
    let targetIndex = relationRandom.integer(0, plan.entities - 2);

    if (targetIndex >= sourceIndex) {
      targetIndex += 1;
    }

    const predicate =
      SYNTHETIC_PREDICATES[relationRandom.weightedIndex(SYNTHETIC_PREDICATE_WEIGHTS)];

    if (!predicate) {
      throw new RangeError('Failed to select a predicate');
    }

    return {
      id: padId('relation', index),
      sourceId: padId('entity', sourceIndex),
      targetId: padId('entity', targetIndex),
      predicate: predicate.name,
      predicateClass: predicate.class,
      createdAt: iso(BASE_TIME + relationRandom.integer(0, YEAR_MS)),
    };
  });

  // Sources and observations.
  const sourceRandom = root.fork('sources');
  const sources: PersonalSourceArtifact[] = Array.from({ length: plan.sources }, (_, index) => {
    const id = padId('source', index);

    return {
      id,
      mediaType: sourceRandom.pick(MEDIA_TYPES),
      sha256: sha256Hex(`slic-synthetic-source/${options.seed}/${id}`),
      lengthBytes: sourceRandom.integer(1_024, 5 * 1024 * 1024),
      acquiredAt: iso(BASE_TIME + sourceRandom.integer(0, YEAR_MS)),
      collector: sourceRandom.pick(COLLECTORS),
    };
  });

  const observationRandom = root.fork('observations');
  const observations: PersonalObservation[] = Array.from(
    { length: plan.observations },
    (_, index) => ({
      id: padId('observation', index),
      sourceId: padId('source', observationRandom.integer(0, plan.sources - 1)),
      locator: locatorFor(observationRandom),
      text: `${capitalize(pseudoWord(observationRandom, 3))} ${pseudoWord(observationRandom, 2)} ${observationRandom.integer(1, 9_999)}`,
      recordedAt: iso(BASE_TIME + observationRandom.integer(0, YEAR_MS)),
    }),
  );

  // Claims.
  const claimRandom = root.fork('claims');
  const claims: PersonalClaim[] = Array.from({ length: plan.claims }, (_, index) => {
    const subject = entities[claimRandom.integer(0, plan.entities - 1)];

    if (!subject) {
      throw new RangeError('Failed to select a claim subject');
    }

    const origin = CLAIM_ORIGINS[claimRandom.weightedIndex(CLAIM_ORIGIN_WEIGHTS)] ?? 'human';
    const assessment =
      CLAIM_ASSESSMENTS[claimRandom.weightedIndex(CLAIM_ASSESSMENT_WEIGHTS)] ?? 'unassessed';
    // An accepted AI proposal has, by definition, been reviewed by a human.
    const reviewStatus: ReviewStatus =
      origin === 'ai_proposal_accepted'
        ? claimRandom.pick(['accepted', 'edited'] as const)
        : (REVIEW_STATUSES[claimRandom.weightedIndex(REVIEW_STATUS_WEIGHTS)] ?? 'none');
    const evidenceCount = plan.observations === 0 ? 0 : claimRandom.integer(0, 3);
    const evidence = new Set<string>();

    while (evidence.size < Math.min(evidenceCount, plan.observations)) {
      evidence.add(padId('observation', claimRandom.integer(0, plan.observations - 1)));
    }

    return {
      id: padId('claim', index),
      subjectId: subject.id,
      statement: `${subject.label} ${pseudoWord(claimRandom, 3)} ${pseudoWord(claimRandom, 2)} ${claimRandom.integer(1, 9_999)}`,
      origin,
      assessment,
      reviewStatus,
      evidenceIds: [...evidence].sort(),
      createdAt: iso(BASE_TIME + claimRandom.integer(0, YEAR_MS)),
    };
  });

  const data: PersonalDatasetData = {
    notes,
    entities,
    relations,
    sources,
    observations,
    claims,
    revisions,
  };

  const objects =
    plan.notes + plan.entities + plan.relations + plan.sources + plan.observations + plan.claims;

  const parameters: Record<string, JsonValue> = {
    size: options.size ?? null,
    recordCount: objects,
    revisionZipfExponent: exponent,
    sourceShare,
    noteBytesMin: PERSONAL_NOTE_BYTES.min,
    noteBytesMax: PERSONAL_NOTE_BYTES.max,
    noteSizeDistribution: 'uniform',
    revisionCountMin: PERSONAL_REVISION_COUNT.min,
    revisionCountMax: PERSONAL_REVISION_COUNT.max,
    mix: { ...PERSONAL_DATASET_MIX },
  };

  const checksum = calculatePersonalDatasetChecksum(options.seed, parameters, data);

  const noteBytes = summarize(notes.map((note) => note.contentBytes));
  const revisionCounts = summarize(notes.map((note) => note.revisionCount));

  const manifest = createDatasetManifest({
    family: 'DS-P',
    seed: options.seed,
    generatorVersion: PERSONAL_DATASET_GENERATOR_VERSION,
    checksum,
    parameters,
    recordCounts: {
      objects,
      notes: notes.length,
      entities: entities.length,
      relations: relations.length,
      sources: sources.length,
      observations: observations.length,
      claims: claims.length,
      revisions: revisions.length,
    },
    distribution: {
      'ratio.notes': notes.length / objects,
      'ratio.entities': entities.length / objects,
      'ratio.relations': relations.length / objects,
      'ratio.sourcesAndObservations': (sources.length + observations.length) / objects,
      'ratio.claims': claims.length / objects,
      'note.bytes.min': noteBytes.min,
      'note.bytes.max': noteBytes.max,
      'note.bytes.mean': noteBytes.mean,
      'note.bytes.total': noteBytes.total,
      'revisions.perNote.min': revisionCounts.min,
      'revisions.perNote.max': revisionCounts.max,
      'revisions.perNote.mean': revisionCounts.mean,
      ...prefixed(
        'revisions.notesWithCount',
        countBy(notes, (note) => String(note.revisionCount)),
      ),
      ...prefixed(
        'entity',
        countBy(entities, (entity) => entity.type),
      ),
      ...prefixed(
        'relation',
        countBy(relations, (relation) => relation.predicate),
      ),
      ...prefixed(
        'claim.origin',
        countBy(claims, (claim) => claim.origin),
      ),
      ...prefixed(
        'claim.assessment',
        countBy(claims, (claim) => claim.assessment),
      ),
      ...prefixed(
        'claim.reviewStatus',
        countBy(claims, (claim) => claim.reviewStatus),
      ),
    },
    limitations: [
      'Record count is interpreted as the number of notes + entities + relations + sources/observations + claims; revisions are additional records (POC-01 does not say whether revisions count towards the total).',
      'Note size is uniform on [512, 20480] bytes; 0.5-20 KB is interpreted as KiB. The documentation gives only the range.',
      'Zipf exponent (default 1) and the source/observation split (default 1:1) are generator parameters; the documentation fixes neither.',
      'Revision bodies are descriptors (size + content seed) rendered on demand with renderRevisionContent; only note heads carry materialised content.',
      'Identifiers are synthetic sequential strings, not UUIDv7 (ADR-011 proposal); key-shape effects on index behaviour are not represented.',
      'Relation endpoints are entities only; the documented model allows any registry object.',
      'Field sets follow type-level documentation only: the field-level data dictionary is not included in this repository edition (Appendix B §6).',
      'Frequencies of claim origin/assessment/review status and of predicates are synthetic assumptions.',
    ],
  });

  return { data, manifest };
}
