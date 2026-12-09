import { ClientRequestError } from '../httpResponses';

/** The learner's chosen lesson difficulty (PRD v7 §3.3). "normal" adds nothing to the prompt. */
export type LearnerDifficultyMode = 'relaxed' | 'normal' | 'challenging';

const LEARNER_DIFFICULTY_MODES: readonly LearnerDifficultyMode[] = ['relaxed', 'normal', 'challenging'];

/** Optional field: absent or empty → undefined; any other unknown value → 400. */
export function parseDifficultyMode(fieldValue: unknown): LearnerDifficultyMode | undefined {
  if (fieldValue === undefined || fieldValue === null || fieldValue === '') return undefined;
  if (typeof fieldValue === 'string' && (LEARNER_DIFFICULTY_MODES as readonly string[]).includes(fieldValue)) {
    return fieldValue as LearnerDifficultyMode;
  }
  throw new ClientRequestError(400, 'invalid_field', `difficultyMode must be one of ${LEARNER_DIFFICULTY_MODES.join(', ')}`);
}

/**
 * One extra prompt line per mode. It only shifts expectations: the three result cases and the
 * one-correction rule stay the same in every mode.
 */
export function describeDifficultyForModel(difficultyMode: LearnerDifficultyMode | undefined): string | null {
  switch (difficultyMode) {
    case 'relaxed':
      return 'Difficulty mode: RELAXED. The learner wants an easy session: very short answers (even one or two words) are fully valid; be extra generous and only correct an error that changes the meaning.';
    case 'challenging':
      return 'Difficulty mode: CHALLENGING. The learner asked for more: a complete answer has at least one full sentence and ideally a reason (e.g. with "parce que"). A correct but bare one- or two-word answer is "fast": praise it and suggest in correctionGerman one longer sentence (in correctedSentence) instead of correcting an error.';
    default:
      return null;
  }
}
