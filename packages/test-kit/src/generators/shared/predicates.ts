/**
 * Predicate classes are the documented enumeration (Appendix B §3). The
 * predicate names and weights below are a generator-local synthetic vocabulary,
 * NOT the product predicate catalogue (predicate_def is not specified in this
 * repository edition).
 */
export const PREDICATE_CLASSES = [
  'identity',
  'structural',
  'semantic',
  'temporal',
  'provenance',
  'analytical',
  'causal',
] as const;

export type PredicateClass = (typeof PREDICATE_CLASSES)[number];

export interface SyntheticPredicate {
  name: string;
  class: PredicateClass;
  weight: number;
}

/** Twelve predicates covering all seven documented classes (POC-03: >= 12 types, mixed classes). */
export const SYNTHETIC_PREDICATES: readonly SyntheticPredicate[] = [
  { name: 'related_to', class: 'semantic', weight: 25 },
  { name: 'references', class: 'semantic', weight: 20 },
  { name: 'associated_with', class: 'semantic', weight: 10 },
  { name: 'part_of', class: 'structural', weight: 10 },
  { name: 'member_of', class: 'structural', weight: 8 },
  { name: 'located_in', class: 'structural', weight: 6 },
  { name: 'derived_from', class: 'provenance', weight: 6 },
  { name: 'extracted_from', class: 'provenance', weight: 4 },
  { name: 'precedes', class: 'temporal', weight: 4 },
  { name: 'supports', class: 'analytical', weight: 3 },
  { name: 'same_as', class: 'identity', weight: 2 },
  { name: 'causes', class: 'causal', weight: 2 },
];

export const SYNTHETIC_PREDICATE_WEIGHTS: readonly number[] = SYNTHETIC_PREDICATES.map(
  (predicate) => predicate.weight,
);
