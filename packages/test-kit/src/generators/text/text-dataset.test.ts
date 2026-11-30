import { describe, expect, it } from 'vitest';
import { validateDatasetManifest } from '../../core/dataset/dataset.js';
import { defined } from '../../core/util/defined.js';
import {
  calculateTextDatasetChecksum,
  DEFAULT_GOLD_QUERY_COUNT,
  GOLD_QUERY_CLASSES,
  generateTextDataset,
  SYNTHETIC_LANGUAGES,
  type TextDatasetData,
  validateTextDataset,
} from './text-dataset.js';

const SEED = 20261115;
const small = generateTextDataset({ seed: SEED, documentCount: 600, queryCount: 70 });

/** Independent relevance oracle: plain string matching over the rendered corpus. */
function oracle(data: TextDatasetData, query: TextDatasetData['queries'][number]): string[] {
  const tokens = (body: string) => new Set(body.split(' '));
  const docs = data.documents;

  switch (query.class) {
    case 'exact':
      return docs.filter((d) => d.title === query.text).map((d) => d.id);
    case 'keyword':
      return docs
        .filter((d) => d.language === query.language && tokens(d.body).has(query.text))
        .map((d) => d.id);
    case 'typo':
      return docs
        .filter(
          (d) => d.language === query.language && tokens(d.body).has(query.intendedText ?? ''),
        )
        .map((d) => d.id);
    case 'phrase':
      return docs
        .filter((d) => d.language === query.language && ` ${d.body} `.includes(` ${query.text} `))
        .map((d) => d.id);
    case 'alias': {
      const entity = data.entities.find((e) => e.alias === query.text);

      return docs.filter((d) => tokens(d.body).has(entity?.name ?? '')).map((d) => d.id);
    }
    case 'cross-language': {
      const concept = (data.lexicon[query.language] ?? []).indexOf(query.text);

      return docs
        .filter(
          (d) =>
            d.language !== query.language &&
            tokens(d.body).has((data.lexicon[d.language] ?? [])[concept] ?? ''),
        )
        .map((d) => d.id);
    }
    case 'temporal-filter':
      return docs
        .filter(
          (d) =>
            d.language === query.language &&
            tokens(d.body).has(query.text) &&
            d.createdAt >= (query.filter?.createdFrom ?? '') &&
            d.createdAt <= (query.filter?.createdTo ?? ''),
        )
        .map((d) => d.id);
    default:
      throw new Error('unknown query class');
  }
}

describe('generateTextDataset', () => {
  it('builds the requested corpus with multiple languages including a non-Latin script', () => {
    expect(small.data.documents).toHaveLength(600);
    expect(small.manifest.recordCounts).toMatchObject({
      documents: 600,
      queries: 70,
      languages: 3,
    });

    const scripts = new Set(small.data.languages.map((l) => SYNTHETIC_LANGUAGES[l]?.script));

    expect(scripts.has('Cyrillic') || scripts.has('Greek')).toBe(true);
    expect(small.data.documents.some((d) => /[\u0400-\u04FF]/.test(d.body))).toBe(true);
    expect(small.data.documents.every((d) => d.title.length > 0 && d.body.length > 0)).toBe(true);
    expect(new Set(small.data.documents.map((d) => d.title)).size).toBe(600);
    expect(validateTextDataset(small.data)).toEqual([]);
  });

  it('spreads queries evenly over the seven documented classes', () => {
    for (const queryClass of GOLD_QUERY_CLASSES) {
      expect(small.manifest.distribution[`gold.class.${queryClass}`]).toBe(10);
    }
  });

  it('every gold query has relevant documents, and they match an independent brute-force oracle', () => {
    for (const query of small.data.queries) {
      expect(query.relevant.length, `${query.id} ${query.class}`).toBeGreaterThan(0);
      expect(query.judgement).toBe('construction');
      expect(query.relevant, `${query.id} ${query.class}`).toEqual(oracle(small.data, query));
    }
  });

  it('typo queries are not words of the lexicon, and cross-language queries differ in language from the relevant documents', () => {
    const allWords = new Set(Object.values(small.data.lexicon).flat());

    for (const query of small.data.queries.filter((q) => q.class === 'typo')) {
      expect(allWords.has(query.text)).toBe(false);
      expect(query.intendedText).not.toBe(query.text);
    }

    for (const query of small.data.queries.filter((q) => q.class === 'cross-language')) {
      for (const id of query.relevant) {
        expect(small.data.documents.find((d) => d.id === id)?.language).not.toBe(query.language);
      }
    }
  });

  it('alias queries use names that never occur in documents', () => {
    const bodies = small.data.documents.map((d) => ` ${d.body} `).join('');

    for (const entity of small.data.entities) {
      expect(bodies.includes(` ${entity.alias} `)).toBe(false);
    }
  });

  it('meets the documented 200-query minimum by default and says it is not hand-labelled', () => {
    const full = generateTextDataset({ seed: SEED, size: 'S' });

    expect(full.manifest.recordCounts.documents).toBe(1_000);
    expect(full.data.queries).toHaveLength(DEFAULT_GOLD_QUERY_COUNT);
    expect(full.data.queries.length).toBeGreaterThanOrEqual(200);
    expect(full.manifest.distribution['gold.humanAnnotators']).toBe(0);
    expect(full.manifest.limitations[0]).toMatch(/NOT the documented gold set/);
    expect(validateTextDataset(full.data)).toEqual([]);
    expect(full.data.queries.every((q) => q.relevant.length > 0)).toBe(true);
  });

  describe('determinism', () => {
    it('same seed and configuration give identical data and manifest', () => {
      const again = generateTextDataset({ seed: SEED, documentCount: 600, queryCount: 70 });

      expect(again.data).toEqual(small.data);
      expect(again.manifest).toEqual(small.manifest);
    });

    it('different seeds, languages or sizes change the checksum', () => {
      for (const other of [
        { seed: SEED + 1, documentCount: 600, queryCount: 70 },
        { seed: SEED, documentCount: 601, queryCount: 70 },
        {
          seed: SEED,
          documentCount: 600,
          queryCount: 70,
          languages: ['synthetic-latin', 'synthetic-greek'],
        },
      ]) {
        expect(generateTextDataset(other).manifest.metadata.checksum).not.toBe(
          small.manifest.metadata.checksum,
        );
      }
    });

    it('any edit to documents, queries or lexicon changes the checksum', () => {
      const { parameters, metadata } = small.manifest;

      expect(calculateTextDatasetChecksum(SEED, parameters, small.data)).toBe(metadata.checksum);

      const [doc] = small.data.documents;
      const [query] = small.data.queries;
      const edits: TextDatasetData[] = [
        {
          ...small.data,
          documents: [
            { ...defined(doc), body: `${doc?.body} x` },
            ...small.data.documents.slice(1),
          ],
        },
        {
          ...small.data,
          queries: [{ ...defined(query), relevant: [] }, ...small.data.queries.slice(1)],
        },
        { ...small.data, lexicon: { ...small.data.lexicon, 'synthetic-latin': ['x'] } },
      ];

      for (const edit of edits) {
        expect(calculateTextDatasetChecksum(SEED, parameters, edit)).not.toBe(metadata.checksum);
      }
    });
  });

  it('emits a valid manifest', () => {
    expect(validateDatasetManifest(small.manifest)).toEqual([]);
    expect(small.manifest.metadata.family).toBe('DS-T');
  });

  describe('rejects invalid configuration', () => {
    it.each([
      ['neither size nor documentCount', { seed: 1 }],
      ['both', { seed: 1, size: 'S' as const, documentCount: 500 }],
      ['too few documents', { seed: 1, documentCount: 99 }],
      [
        'unknown language',
        { seed: 1, documentCount: 500, languages: ['klingon', 'synthetic-latin'] },
      ],
      ['one language', { seed: 1, documentCount: 500, languages: ['synthetic-latin'] }],
      [
        'duplicate languages',
        { seed: 1, documentCount: 500, languages: ['synthetic-greek', 'synthetic-greek'] },
      ],
      [
        'no non-Latin script',
        { seed: 1, documentCount: 500, languages: ['synthetic-latin', 'synthetic-latin'] },
      ],
      ['fewer queries than classes', { seed: 1, documentCount: 500, queryCount: 6 }],
      ['invalid seed', { seed: 2 ** 32, documentCount: 500 }],
    ])('%s', (_name, options) => {
      expect(() => generateTextDataset(options)).toThrow(
        /Provide exactly|must|At least|Unknown|unique|Seed/,
      );
    });

    it('fails clearly when the corpus cannot supply enough distinct queries', () => {
      expect(() => generateTextDataset({ seed: 1, documentCount: 100, queryCount: 5_000 })).toThrow(
        /Cannot construct/,
      );
    });
  });
});
