/**
 * PRD 4.5 calibration, done once at build time instead of in the app: the model audio of every
 * Nachsprechen sentence is assessed by Azure; words the reference itself scores below 85 are
 * stored so the app never flags them in that sentence.
 */
import type { AssessedWord } from '@franzoesisch/speech-shared';

export const REFERENCE_CALIBRATION_MINIMUM_ACCURACY = 85;
/** Bump to force a new assessment of every reference (e.g. after changing the assessment settings). */
export const CALIBRATION_VERSION = 'calibration-v1';

export interface ReferenceCalibrationSummary {
  referenceWordScores: { word: string; accuracyScore: number }[];
  referenceUnreliableWords: string[];
}

export function summarizeReferenceAssessment(assessedWords: readonly AssessedWord[]): ReferenceCalibrationSummary {
  const referenceWordScores = assessedWords
    .filter((assessedWord) => assessedWord.errorType !== 'Insertion' && assessedWord.word.trim() !== '')
    .map((assessedWord) => ({ word: assessedWord.word, accuracyScore: assessedWord.errorType === 'Omission' ? 0 : Math.round(assessedWord.accuracyScore) }));
  const referenceUnreliableWords = [
    ...new Set(
      referenceWordScores
        .filter((wordScore) => wordScore.accuracyScore < REFERENCE_CALIBRATION_MINIMUM_ACCURACY)
        .map((wordScore) => wordScore.word.toLowerCase()),
    ),
  ];
  return { referenceWordScores, referenceUnreliableWords };
}
