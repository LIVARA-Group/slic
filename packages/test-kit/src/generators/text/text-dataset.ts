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
  ZipfSampler,
} from '../shared/distribution.js';

export const TEXT_DATASET_GENERATOR_VERSION = '1.0.0';

/** POC-04: 10^3 / 10^4 / 10^5 documents. */
export const TEXT_DATASET_SIZES = { S: 1_000, M: 10_000, L: 100_000 } as const;
export type TextDatasetSize = keyof typeof TEXT_DATASET_SIZES;

/** POC-04 query classes: exact, keyword, phrase, alias, typo, cross-language, temporal filter. */
export const GOLD_QUERY_CLASSES = [
  'exact',
  'keyword',
  'phrase',
  'alias',
  'typo',
  'cross-language',
  'temporal-filter',
] as const;
export type GoldQueryClass = (typeof GOLD_QUERY_CLASSES)[number];

/** POC-04: the gold set has at least 200 queries. */
export const DOCUMENTED_MIN_GOLD_QUERIES = 200;
export const DEFAULT_GOLD_QUERY_COUNT = 210;
export const CONCEPT_COUNT = 3_000;

interface LanguageDefinition {
  script: 'Latin' | 'Cyrillic' | 'Greek';
  onsets: readonly string[];
  nuclei: readonly string[];
}

/**
 * Synthetic pseudo-languages. They share one concept inventory, so a concept
 * has a different surface word in every language (this is what makes
 * cross-language queries constructible). They are NOT natural languages:
 * morphology, stemming, scripts without whitespace, and right-to-left text are
 * not represented (OQ-14 decides the real language set).
 */
export const SYNTHETIC_LANGUAGES: Record<string, LanguageDefinition> = {
  'synthetic-latin': {
    script: 'Latin',
    onsets: 'bdfgklmnprstvz'.split(''),
    nuclei: 'aeiou'.split(''),
  },
  'synthetic-cyrillic': {
    script: 'Cyrillic',
    onsets: 'бвгдклмнпрстз'.split(''),
    nuclei: 'аеиоу'.split(''),
  },
  'synthetic-greek': {
    script: 'Greek',
    onsets: 'βγδκλμνπρστζ'.split(''),
    nuclei: 'αεηιου'.split(''),
  },
};

export const DEFAULT_TEXT_LANGUAGES = ['synthetic-latin', 'synthetic-cyrillic', 'synthetic-greek'];

export interface TextDatasetOptions {
  seed: number;
  /** Documented preset. Exactly one of `size` and `documentCount` is required. */
  size?: TextDatasetSize;
  documentCount?: number;
  /** Languages, at least two and at least one non-Latin script. */
  languages?: readonly string[];
  /** Gold queries, spread evenly across the seven classes. Default 210. */
  queryCount?: number;
}

export interface TextDocument {
  id: string;
  language: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface TextEntity {
  /** Canonical name, mentioned in documents. */
  name: string;
  /** Alternative name, never present in documents. */
  alias: string;
}

export interface GoldQuery {
  id: string;
  class: GoldQueryClass;
  text: string;
  /** Language of `text` (typo queries: of the misspelled word). */
  language: string;
  /** createdAt window applied to the query (temporal-filter class only). */
  filter: { createdFrom: string; createdTo: string } | null;
  /** Binary relevance: every document that satisfies the query by construction. */
  relevant: string[];
  /** typo class: the correctly spelled word the query should resolve to. */
  intendedText: string | null;
  /**
   * Always `construction`: relevance derives from how the corpus was built.
   * It is not a human judgement and has no annotators.
   */
  judgement: 'construction';
}

export interface TextDatasetData {
  languages: string[];
  /** lexicon[language][concept] is the surface word of a concept. */
  lexicon: Record<string, string[]>;
  entities: TextEntity[];
  documents: TextDocument[];
  queries: GoldQuery[];
}

const BASE_TIME = Date.UTC(2023, 0, 1);
const THREE_YEARS_MS = 3 * 365 * 86_400_000;
const DAY_MS = 86_400_000;
const MAX_RELEVANT = 50;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function word(random: SeededRandom, language: LanguageDefinition): string {
  let result = '';

  for (let i = random.integer(2, 4); i > 0; i -= 1) {
    result += random.pick(language.onsets) + random.pick(language.nuclei);
  }

  return result;
}

function validate(options: TextDatasetOptions) {
  const { size, documentCount } = options;

  if ((size === undefined) === (documentCount === undefined)) {
    throw new TypeError('Provide exactly one of size and documentCount');
  }

  let documents: number;

  if (size !== undefined) {
    if (!Object.hasOwn(TEXT_DATASET_SIZES, size)) {
      throw new RangeError('size must be one of: S, M, L');
    }

    documents = TEXT_DATASET_SIZES[size];
  } else {
    documents = defined(documentCount);
  }

  if (!Number.isSafeInteger(documents) || documents < 100 || documents > 1_000_000) {
    throw new RangeError('documentCount must be an integer in [100, 1000000]');
  }

  const languages = [...(options.languages ?? DEFAULT_TEXT_LANGUAGES)];

  for (const language of languages) {
    if (!Object.hasOwn(SYNTHETIC_LANGUAGES, language)) {
      throw new RangeError(`Unknown language: ${language}`);
    }
  }

  if (new Set(languages).size !== languages.length) {
    throw new RangeError('languages must be unique');
  }

  if (languages.length < 2) {
    throw new RangeError('At least two languages are required (cross-language queries)');
  }

  if (!languages.some((language) => SYNTHETIC_LANGUAGES[language]?.script !== 'Latin')) {
    throw new RangeError('At least one non-Latin script is required (POC-04)');
  }

  const queryCount = options.queryCount ?? DEFAULT_GOLD_QUERY_COUNT;

  if (
    !Number.isSafeInteger(queryCount) ||
    queryCount < GOLD_QUERY_CLASSES.length ||
    queryCount > 5_000
  ) {
    throw new RangeError(`queryCount must be an integer in [${GOLD_QUERY_CLASSES.length}, 5000]`);
  }

  return { documents, languages, queryCount };
}

function misspell(random: SeededRandom, text: string, alphabet: readonly string[]): string {
  const chars = Array.from(text);
  const position = random.integer(1, chars.length - 2);

  switch (random.integer(0, 2)) {
    case 0: {
      const replacement = random.pick(alphabet.filter((letter) => letter !== chars[position]));

      chars[position] = replacement;
      break;
    }
    case 1:
      chars.splice(position, 1);
      break;
    default: {
      const next = chars[position + 1] ?? '';

      chars[position + 1] = chars[position] ?? '';
      chars[position] = next;
    }
  }

  return chars.join('');
}

type QuerySpec =
  | { class: 'exact'; doc: number }
  | { class: 'keyword' | 'typo'; language: number; concept: number; text: string; intended: string }
  | { class: 'phrase'; language: number; tokens: [number, number, number] }
  | { class: 'alias'; entity: number }
  | {
      class: 'cross-language';
      concept: number;
      text: string;
      queryLanguage: number;
    }
  | { class: 'temporal-filter'; language: number; concept: number; from: number; to: number };

export function calculateTextDatasetChecksum(
  seed: number,
  parameters: Record<string, JsonValue>,
  data: TextDatasetData,
): string {
  return new DatasetChecksum({
    family: 'DS-T',
    seed,
    generatorVersion: TEXT_DATASET_GENERATOR_VERSION,
  })
    .addJson('parameters', parameters)
    .addJson('lexicon', data.lexicon)
    .addJsonRecords('entities', data.entities)
    .addJsonRecords('documents', data.documents)
    .addJsonRecords('queries', data.queries)
    .digest();
}

export function generateTextDataset(
  options: TextDatasetOptions,
): GeneratedDataset<TextDatasetData> {
  const { documents: documentCount, languages, queryCount } = validate(options);
  const root = new SeededRandom(options.seed);
  const definitions = languages.map((language) => defined(SYNTHETIC_LANGUAGES[language]));

  // Lexicon: unique surface words per language, entity names unique across everything.
  const lexiconRandom = root.fork('lexicon');
  const taken = new Set<string>();
  const lexicon: Record<string, string[]> = {};

  for (const [index, language] of languages.entries()) {
    const definition = defined(definitions[index]);
    const words: string[] = [];

    while (words.length < CONCEPT_COUNT) {
      const candidate = word(lexiconRandom, definition);

      if (!taken.has(candidate)) {
        taken.add(candidate);
        words.push(candidate);
      }
    }

    lexicon[language] = words;
  }

  const entityCount = Math.max(60, Math.floor(documentCount / 10));
  const entityRandom = root.fork('entities');
  const latin = defined(SYNTHETIC_LANGUAGES['synthetic-latin']);
  const entities: TextEntity[] = [];

  while (entities.length < entityCount) {
    const name = capitalize(word(entityRandom, latin));
    const alias = capitalize(word(entityRandom, latin));

    if (
      name !== alias &&
      !taken.has(name.toLowerCase()) &&
      !taken.has(alias.toLowerCase()) &&
      !taken.has(name) &&
      !taken.has(alias)
    ) {
      taken.add(name);
      taken.add(alias);
      entities.push({ name, alias });
    }
  }

  // Documents. Token t < CONCEPT_COUNT is a concept; otherwise entity t - CONCEPT_COUNT.
  const docRandom = root.fork('documents');
  const zipf = new ZipfSampler(1, CONCEPT_COUNT, 1.1);
  const vocabulary = CONCEPT_COUNT + entityCount;
  const offsets = new Uint32Array(documentCount + 1);
  const tokenChunks: Int32Array[] = [];
  const docLanguage = new Uint8Array(documentCount);
  const docTime = new Float64Array(documentCount);
  const dfByLanguage = languages.map(() => new Uint32Array(vocabulary));
  const seenStamp = new Int32Array(vocabulary).fill(-1);
  const documents: TextDocument[] = [];

  for (let index = 0; index < documentCount; index += 1) {
    const languageIndex = docRandom.integer(0, languages.length - 1);
    const language = defined(languages[languageIndex]);
    const words = defined(lexicon[language]);
    const length = docRandom.integer(40, 160);
    const tokens = new Int32Array(length);

    for (let position = 0; position < length; position += 1) {
      tokens[position] = zipf.sample(docRandom) - 1;
    }

    if (docRandom.chance(0.3)) {
      for (let mentions = docRandom.integer(1, 2); mentions > 0; mentions -= 1) {
        tokens[docRandom.integer(0, length - 1)] =
          CONCEPT_COUNT + docRandom.integer(0, entityCount - 1);
      }
    }

    const rendered = Array.from(tokens, (token) =>
      token < CONCEPT_COUNT ? defined(words[token]) : defined(entities[token - CONCEPT_COUNT]).name,
    );
    const title = [rendered[0], rendered[1], `n${index + 1}`].join(' ');
    const createdMs = BASE_TIME + docRandom.integer(0, THREE_YEARS_MS);

    for (const token of tokens) {
      if (seenStamp[token] !== index) {
        seenStamp[token] = index;
        const df = defined(dfByLanguage[languageIndex]);

        df[token] = defined(df[token]) + 1;
      }
    }

    docLanguage[index] = languageIndex;
    docTime[index] = createdMs;
    offsets[index + 1] = defined(offsets[index]) + length;
    tokenChunks.push(tokens);
    documents.push({
      id: padId('doc', index),
      language,
      title,
      body: rendered.join(' '),
      createdAt: iso(createdMs),
    });
  }

  const tokenAt = (doc: number, position: number): number =>
    defined(defined(tokenChunks[doc])[position]);
  const lengthOf = (doc: number): number => defined(offsets[doc + 1]) - defined(offsets[doc]);

  // Queries: select specifications first, then resolve relevance in one corpus scan.
  const queryRandom = root.fork('queries');
  const perClass = apportion(
    queryCount,
    GOLD_QUERY_CLASSES.map(() => 1),
  );
  const specs: QuerySpec[] = [];
  const seenQueries = new Set<string>();

  const rareConcept = (doc: number, minDf = 1, maxDf = MAX_RELEVANT): number | null => {
    const languageIndex = defined(docLanguage[doc]);
    const df = defined(dfByLanguage[languageIndex]);
    const candidates: number[] = [];

    for (let p = 0; p < lengthOf(doc); p += 1) {
      const token = tokenAt(doc, p);

      if (token < CONCEPT_COUNT && defined(df[token]) >= minDf && defined(df[token]) <= maxDf) {
        candidates.push(token);
      }
    }

    return candidates.length === 0 ? null : queryRandom.pick(candidates);
  };

  const claim = (key: string): boolean => {
    if (seenQueries.has(key)) return false;

    seenQueries.add(key);

    return true;
  };

  for (const [classIndex, queryClass] of GOLD_QUERY_CLASSES.entries()) {
    let made = 0;
    let attempts = 0;

    while (made < defined(perClass[classIndex])) {
      attempts += 1;

      if (attempts > 5_000) {
        throw new RangeError(
          `Cannot construct ${perClass[classIndex]} distinct "${queryClass}" queries from this corpus; use more documents or fewer queries`,
        );
      }

      const doc = queryRandom.integer(0, documentCount - 1);
      const languageIndex = defined(docLanguage[doc]);
      const language = defined(languages[languageIndex]);
      const words = defined(lexicon[language]);

      switch (queryClass) {
        case 'exact': {
          if (claim(`exact:${doc}`)) {
            specs.push({ class: 'exact', doc });
            made += 1;
          }

          break;
        }
        case 'keyword':
        case 'typo': {
          const concept = rareConcept(doc);
          const text = concept === null ? '' : defined(words[concept]);

          if (concept !== null && (queryClass === 'keyword' || text.length >= 4)) {
            const query =
              queryClass === 'typo'
                ? misspell(
                    queryRandom,
                    text,
                    defined(definitions[languageIndex]).onsets.concat(
                      defined(definitions[languageIndex]).nuclei,
                    ),
                  )
                : text;

            if (
              (queryClass === 'keyword' || !taken.has(query)) &&
              claim(`${queryClass}:${language}:${query}`)
            ) {
              specs.push({
                class: queryClass,
                language: languageIndex,
                concept,
                text: query,
                intended: text,
              });
              made += 1;
            }
          }

          break;
        }
        case 'phrase': {
          const length = lengthOf(doc);
          const start = queryRandom.integer(0, length - 3);
          const tokens: [number, number, number] = [
            tokenAt(doc, start),
            tokenAt(doc, start + 1),
            tokenAt(doc, start + 2),
          ];

          if (
            tokens.every((token) => token < CONCEPT_COUNT) &&
            claim(`phrase:${language}:${tokens.join('.')}`)
          ) {
            specs.push({ class: 'phrase', language: languageIndex, tokens });
            made += 1;
          }

          break;
        }
        case 'alias': {
          const entity = queryRandom.integer(0, entityCount - 1);
          const df = dfByLanguage.reduce(
            (sum, perLanguage) => sum + defined(perLanguage[CONCEPT_COUNT + entity]),
            0,
          );

          if (df >= 1 && df <= MAX_RELEVANT && claim(`alias:${entity}`)) {
            specs.push({ class: 'alias', entity });
            made += 1;
          }

          break;
        }
        case 'cross-language': {
          const targetIndex = queryRandom.integer(0, languages.length - 1);
          const concept = rareConcept(doc);

          if (targetIndex !== languageIndex && concept !== null) {
            // Relevant: every document, in any language other than the query's, containing the concept.
            const total = dfByLanguage.reduce(
              (sum, perLanguage, index) =>
                index === targetIndex ? sum : sum + defined(perLanguage[concept]),
              0,
            );
            const queryLanguage = defined(languages[targetIndex]);
            const text = defined(defined(lexicon[queryLanguage])[concept]);

            if (total <= MAX_RELEVANT && claim(`cross:${queryLanguage}:${concept}`)) {
              specs.push({ class: 'cross-language', concept, text, queryLanguage: targetIndex });
              made += 1;
            }
          }

          break;
        }
        case 'temporal-filter': {
          const concept = rareConcept(doc, 3);

          if (concept !== null) {
            const centre = defined(docTime[doc]);
            const from = centre - queryRandom.integer(30, 365) * DAY_MS;
            const to = centre + queryRandom.integer(30, 365) * DAY_MS;

            if (claim(`temporal:${language}:${concept}:${Math.floor(from / DAY_MS)}`)) {
              specs.push({ class: 'temporal-filter', language: languageIndex, concept, from, to });
              made += 1;
            }
          }

          break;
        }
      }
    }
  }

  // Resolve relevance by scanning the corpus once.
  const relevant: Array<Set<number>> = specs.map(() => new Set<number>());
  const byConcept = new Map<string, number[]>();
  const byPhrase = new Map<number, number[]>();
  const byEntity = new Map<number, number[]>();
  const byCross = new Map<number, number[]>();

  for (const [index, spec] of specs.entries()) {
    switch (spec.class) {
      case 'exact':
        relevant[index]?.add(spec.doc);
        break;
      case 'cross-language':
        byCross.set(spec.concept, [...(byCross.get(spec.concept) ?? []), index]);
        break;
      case 'keyword':
      case 'typo':
      case 'temporal-filter': {
        const key = `${spec.language}:${spec.concept}`;

        byConcept.set(key, [...(byConcept.get(key) ?? []), index]);
        break;
      }
      case 'phrase': {
        const [a, b, c] = spec.tokens;
        const key = (a * vocabulary + b) * vocabulary + c;

        byPhrase.set(key, [...(byPhrase.get(key) ?? []), index]);
        break;
      }
      case 'alias':
        byEntity.set(spec.entity, [...(byEntity.get(spec.entity) ?? []), index]);
        break;
    }
  }

  for (let doc = 0; doc < documentCount; doc += 1) {
    const languageIndex = defined(docLanguage[doc]);
    const length = lengthOf(doc);
    const present = new Set<number>();

    for (let p = 0; p < length; p += 1) {
      const token = tokenAt(doc, p);

      present.add(token);

      if (p + 2 < length && byPhrase.size > 0) {
        const hits = byPhrase.get(
          (token * vocabulary + tokenAt(doc, p + 1)) * vocabulary + tokenAt(doc, p + 2),
        );

        for (const index of hits ?? []) {
          const spec = defined(specs[index]);

          if (spec.class === 'phrase' && spec.language === languageIndex) {
            relevant[index]?.add(doc);
          }
        }
      }
    }

    for (const token of present) {
      if (token >= CONCEPT_COUNT) {
        for (const index of byEntity.get(token - CONCEPT_COUNT) ?? []) relevant[index]?.add(doc);

        continue;
      }

      for (const index of byCross.get(token) ?? []) {
        const spec = defined(specs[index]);

        if (spec.class === 'cross-language' && spec.queryLanguage !== languageIndex) {
          relevant[index]?.add(doc);
        }
      }

      for (const index of byConcept.get(`${languageIndex}:${token}`) ?? []) {
        const spec = defined(specs[index]);

        if (
          spec.class !== 'temporal-filter' ||
          (defined(docTime[doc]) >= spec.from && defined(docTime[doc]) <= spec.to)
        ) {
          relevant[index]?.add(doc);
        }
      }
    }
  }

  const queries: GoldQuery[] = specs.map((spec, index) => {
    const ids = [...defined(relevant[index])].sort((a, b) => a - b).map((doc) => padId('doc', doc));
    const common = {
      id: padId('q', index),
      relevant: ids,
      judgement: 'construction' as const,
      filter: null,
      intendedText: null,
    };

    switch (spec.class) {
      case 'exact': {
        const doc = defined(documents[spec.doc]);

        return { ...common, class: 'exact', text: doc.title, language: doc.language };
      }
      case 'keyword':
        return {
          ...common,
          class: 'keyword',
          text: spec.text,
          language: defined(languages[spec.language]),
        };
      case 'typo':
        return {
          ...common,
          class: 'typo',
          text: spec.text,
          language: defined(languages[spec.language]),
          intendedText: spec.intended,
        };
      case 'phrase': {
        const wordsOf = defined(lexicon[defined(languages[spec.language])]);

        return {
          ...common,
          class: 'phrase',
          text: spec.tokens.map((token) => wordsOf[token]).join(' '),
          language: defined(languages[spec.language]),
        };
      }
      case 'alias':
        return {
          ...common,
          class: 'alias',
          text: defined(entities[spec.entity]).alias,
          language: 'synthetic-latin',
        };
      case 'cross-language':
        return {
          ...common,
          class: 'cross-language',
          text: spec.text,
          language: defined(languages[spec.queryLanguage]),
        };
      case 'temporal-filter': {
        const words = defined(lexicon[defined(languages[spec.language])]);

        return {
          ...common,
          class: 'temporal-filter',
          text: defined(words[spec.concept]),
          language: defined(languages[spec.language]),
          filter: { createdFrom: iso(spec.from), createdTo: iso(spec.to) },
        };
      }
      default:
        throw new RangeError('Unknown query class');
    }
  });

  const data: TextDatasetData = { languages, lexicon, entities, documents, queries };
  const parameters: Record<string, JsonValue> = {
    size: options.size ?? null,
    documentCount,
    languages,
    queryCount,
    conceptCount: CONCEPT_COUNT,
    entityCount,
    zipfExponent: 1.1,
    documentTokens: { min: 40, max: 160 },
  };
  const checksum = calculateTextDatasetChecksum(options.seed, parameters, data);
  const bodyTokens = defined(offsets[documentCount]);

  return {
    data,
    manifest: createDatasetManifest({
      family: 'DS-T',
      seed: options.seed,
      generatorVersion: TEXT_DATASET_GENERATOR_VERSION,
      checksum,
      parameters,
      recordCounts: {
        documents: documentCount,
        queries: queries.length,
        concepts: CONCEPT_COUNT,
        entities: entityCount,
        languages: languages.length,
      },
      distribution: {
        'document.tokens.mean': bodyTokens / documentCount,
        'gold.queriesBelowDocumentedMinimum': queries.length < DOCUMENTED_MIN_GOLD_QUERIES ? 1 : 0,
        'gold.humanAnnotators': 0,
        'gold.relevant.max': Math.max(...queries.map((query) => query.relevant.length)),
        'gold.relevant.min': Math.min(...queries.map((query) => query.relevant.length)),
        ...prefixed(
          'documents.language',
          countBy(documents, (doc) => doc.language),
        ),
        ...prefixed(
          'gold.class',
          countBy(queries, (query) => query.class),
        ),
      },
      limitations: [
        'NOT the documented gold set: POC-04 requires >= 200 hand-labelled queries judged by >= 2 annotators. These judgements are derived by construction, binary, and have no annotators; gold-set ownership is an open decision.',
        'Languages are synthetic pseudo-languages sharing one concept inventory (OQ-14 decides the real language set); stemming, morphology, scripts without whitespace and right-to-left text are not represented.',
        'Documents are whitespace-separated tokens without punctuation; one token is one concept or entity name.',
        'Relevance is exact-by-construction: a keyword query is relevant to every document of that language containing the word; typo queries are relevant to the intended word; alias queries to documents mentioning the canonical name.',
        'Relevance is binary, so nDCG@10 degenerates to a binary-gain nDCG.',
        `The documented minimum of ${DOCUMENTED_MIN_GOLD_QUERIES} queries is met only when queryCount >= ${DOCUMENTED_MIN_GOLD_QUERIES} (the default is ${DEFAULT_GOLD_QUERY_COUNT}).`,
      ],
    }),
  };
}

/** Structural invariants of DS-T data. Returns issues; empty means valid. */
export function validateTextDataset(data: TextDatasetData): string[] {
  const issues: string[] = [];
  const ids = new Set(data.documents.map((doc) => doc.id));

  if (ids.size !== data.documents.length) issues.push('duplicate document ids');

  for (const query of data.queries) {
    if (query.relevant.length === 0) issues.push(`${query.id}: no relevant document`);

    for (const id of query.relevant) {
      if (!ids.has(id)) issues.push(`${query.id}: relevant document ${id} does not exist`);
    }

    if (query.class === 'temporal-filter' && query.filter === null)
      issues.push(`${query.id}: missing filter`);
  }

  const languages = new Set(data.languages);

  for (const doc of data.documents) {
    if (!languages.has(doc.language)) issues.push(`${doc.id}: unknown language`);

    if (issues.length > 20) break;
  }

  return issues;
}
