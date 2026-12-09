import type { NachsprechenExercise } from '@franzoesisch/content-schema';
import { normalizeAssessedWord } from './scoring/attemptHistory';
import type { ReferenceWordScore } from './scoring/referenceCalibration';

/** Build-time calibration (content:build) → the shape the scoring uses. null before the first build with Azure. */
export function toReferenceCalibration(exercise: { referenceWordScores?: NachsprechenExercise['referenceWordScores'] }): ReferenceWordScore[] | null {
  if (!exercise.referenceWordScores || exercise.referenceWordScores.length === 0) return null;
  return exercise.referenceWordScores.map((wordScore) => ({ normalizedWord: normalizeAssessedWord(wordScore.word), accuracyScore: wordScore.accuracyScore }));
}
