import {
  CLAIM_ASSESSMENTS,
  CLAIM_ORIGINS,
  ENTITY_TYPES,
  LOCATOR_KINDS,
  PERSONAL_NOTE_BYTES,
  PERSONAL_REVISION_COUNT,
  type PersonalDatasetData,
  REVIEW_STATUSES,
  renderRevisionContent,
} from './personal-dataset.js';

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();

  for (const id of ids) {
    if (seen.has(id)) repeated.add(id);

    seen.add(id);
  }

  return [...repeated];
}

/**
 * Checks the structural invariants a DS-P dataset must satisfy: unique ids,
 * resolvable references, documented enum values, size constraints and
 * contiguous revision histories. Returns issues; empty means valid.
 */
export function validatePersonalDataset(data: PersonalDatasetData): string[] {
  const issues: string[] = [];
  const noteIds = new Set(data.notes.map((note) => note.id));
  const entityIds = new Set(data.entities.map((entity) => entity.id));
  const sourceIds = new Set(data.sources.map((source) => source.id));
  const observationIds = new Set(data.observations.map((observation) => observation.id));

  for (const [kind, records] of Object.entries({
    notes: data.notes,
    entities: data.entities,
    relations: data.relations,
    sources: data.sources,
    observations: data.observations,
    claims: data.claims,
    revisions: data.revisions,
  })) {
    for (const id of duplicates(records.map((record) => record.id))) {
      issues.push(`duplicate ${kind} id: ${id}`);
    }
  }

  for (const note of data.notes) {
    const bytes = Buffer.byteLength(note.content, 'utf8');

    if (bytes !== note.contentBytes) {
      issues.push(`${note.id}: contentBytes ${note.contentBytes} != actual ${bytes}`);
    }

    if (bytes < PERSONAL_NOTE_BYTES.min || bytes > PERSONAL_NOTE_BYTES.max) {
      issues.push(`${note.id}: content size ${bytes} outside documented range`);
    }

    if (
      note.revisionCount < PERSONAL_REVISION_COUNT.min ||
      note.revisionCount > PERSONAL_REVISION_COUNT.max
    ) {
      issues.push(`${note.id}: revisionCount ${note.revisionCount} outside documented range`);
    }
  }

  for (const entity of data.entities) {
    if (!(ENTITY_TYPES as readonly string[]).includes(entity.type)) {
      issues.push(`${entity.id}: undocumented entity type ${entity.type}`);
    }

    for (const text of [entity.label, ...entity.aliases]) {
      if (text.length < 1 || text.length > 300 || text !== text.normalize('NFC')) {
        issues.push(`${entity.id}: label/alias must be NFC with 1-300 characters`);
      }
    }
  }

  for (const relation of data.relations) {
    if (!entityIds.has(relation.sourceId) || !entityIds.has(relation.targetId)) {
      issues.push(`${relation.id}: endpoint does not resolve to an entity`);
    }

    if (relation.sourceId === relation.targetId) {
      issues.push(`${relation.id}: self-relation`);
    }
  }

  for (const observation of data.observations) {
    if (!sourceIds.has(observation.sourceId)) {
      issues.push(`${observation.id}: source ${observation.sourceId} does not exist`);
    }

    if (!(LOCATOR_KINDS as readonly string[]).includes(observation.locator.kind)) {
      issues.push(`${observation.id}: undocumented locator kind`);
    }
  }

  for (const claim of data.claims) {
    if (!entityIds.has(claim.subjectId)) {
      issues.push(`${claim.id}: subject does not exist`);
    }

    for (const evidenceId of claim.evidenceIds) {
      if (!observationIds.has(evidenceId)) {
        issues.push(`${claim.id}: evidence ${evidenceId} does not exist`);
      }
    }

    if (
      !(CLAIM_ORIGINS as readonly string[]).includes(claim.origin) ||
      !(CLAIM_ASSESSMENTS as readonly string[]).includes(claim.assessment) ||
      !(REVIEW_STATUSES as readonly string[]).includes(claim.reviewStatus)
    ) {
      issues.push(`${claim.id}: undocumented origin, assessment or review status`);
    }

    if (
      claim.origin === 'ai_proposal_accepted' &&
      claim.reviewStatus !== 'accepted' &&
      claim.reviewStatus !== 'edited'
    ) {
      issues.push(`${claim.id}: an accepted AI proposal must carry an accepted/edited review`);
    }
  }

  const byNote = new Map<string, typeof data.revisions>();

  for (const revision of data.revisions) {
    if (!noteIds.has(revision.noteId)) {
      issues.push(`${revision.id}: note ${revision.noteId} does not exist`);
      continue;
    }

    byNote.set(revision.noteId, [...(byNote.get(revision.noteId) ?? []), revision]);
  }

  for (const note of data.notes) {
    const history = byNote.get(note.id) ?? [];

    if (history.length !== note.revisionCount) {
      issues.push(`${note.id}: ${history.length} revisions, expected ${note.revisionCount}`);
      continue;
    }

    for (const [index, revision] of history.entries()) {
      const isHead = index === history.length - 1;

      if (revision.revision !== index + 1) {
        issues.push(`${note.id}: revision numbers are not contiguous`);
      }

      if (isHead !== (revision.txTo === null)) {
        issues.push(`${revision.id}: only the head revision may have an open tx interval`);
      }

      const next = history[index + 1];

      if (next && revision.txTo !== next.txFrom) {
        issues.push(`${revision.id}: txTo does not equal the next revision's txFrom`);
      }
    }

    const head = history[history.length - 1];

    if (head && renderRevisionContent(head) !== note.content) {
      issues.push(`${note.id}: head revision does not reproduce the note content`);
    }
  }

  return issues;
}
