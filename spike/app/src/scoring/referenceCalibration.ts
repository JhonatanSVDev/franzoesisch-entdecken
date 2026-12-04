/**
 * Reference calibration (PRD 4.5): the model audio of each sentence is also assessed with Azure.
 * If the reference itself scores below 85 on a word, Azure is unreliable for that word in that
 * sentence, so the word is never flagged there.
 */
import { normalizeAssessedWord } from './attemptHistory';
import { selectReferenceWords, type PronunciationWordAssessment } from './pronunciationTypes';

export interface ReferenceWordScore {
  normalizedWord: string;
  accuracyScore: number;
}

export function buildReferenceCalibration(referenceAssessment: readonly PronunciationWordAssessment[]): ReferenceWordScore[] {
  return selectReferenceWords(referenceAssessment).map((assessedWord) => ({
    normalizedWord: normalizeAssessedWord(assessedWord.word),
    accuracyScore: assessedWord.errorType === 'Omission' ? 0 : assessedWord.accuracyScore,
  }));
}

export function isWordExemptByCalibration(
  wordPosition: number,
  normalizedWord: string,
  referenceCalibration: readonly ReferenceWordScore[] | null,
  minimumReferenceAccuracy: number,
): boolean {
  if (!referenceCalibration) return false;
  const scoreAtPosition = referenceCalibration[wordPosition];
  const referenceScore =
    scoreAtPosition?.normalizedWord === normalizedWord
      ? scoreAtPosition
      : referenceCalibration.find((referenceWordScore) => referenceWordScore.normalizedWord === normalizedWord);
  return referenceScore !== undefined && referenceScore.accuracyScore < minimumReferenceAccuracy;
}
