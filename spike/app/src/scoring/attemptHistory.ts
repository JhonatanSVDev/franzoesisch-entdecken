/**
 * Consistency rule (PRD 4.5): Azure scores vary between attempts, so a word is only flagged for
 * improvement if it stays below the threshold in at least 2 of the last 3 attempts of that sentence
 * (the current attempt included, and the current attempt must be weak too). On the first attempt
 * a word is only flagged below 50. An omitted word (not said at all) is always flagged.
 */
import type { ScoringThresholds } from '../config/appConfig';
import { selectReferenceWords, type PronunciationWordAssessment } from './pronunciationTypes';
import { normalizeFrenchText } from './textNormalization';

export interface WordAccuracyRecord {
  normalizedWord: string;
  accuracyScore: number;
  wasOmitted: boolean;
}

/** One online attempt, reference words in sentence order. */
export type AttemptWordRecords = readonly WordAccuracyRecord[];

export function normalizeAssessedWord(wordText: string): string {
  return normalizeFrenchText(wordText).replace(/ /g, '');
}

export function toAttemptWordRecords(assessedWords: readonly PronunciationWordAssessment[]): WordAccuracyRecord[] {
  return selectReferenceWords(assessedWords).map((assessedWord) => ({
    normalizedWord: normalizeAssessedWord(assessedWord.word),
    accuracyScore: assessedWord.accuracyScore,
    wasOmitted: assessedWord.errorType === 'Omission',
  }));
}

export interface WordFlagQuestion {
  wordPosition: number;
  normalizedWord: string;
  currentAccuracy: number;
  wasOmitted: boolean;
  /** Earlier attempts of the same sentence, oldest first (the current one NOT included). */
  previousAttempts: readonly AttemptWordRecords[];
  thresholds: ScoringThresholds;
}

function findSameWordInAttempt(attemptRecords: AttemptWordRecords, wordPosition: number, normalizedWord: string): WordAccuracyRecord | null {
  const recordAtPosition = attemptRecords[wordPosition];
  if (recordAtPosition?.normalizedWord === normalizedWord) return recordAtPosition;
  return attemptRecords.find((attemptRecord) => attemptRecord.normalizedWord === normalizedWord) ?? null;
}

export function isWordConsistentlyWeak(question: WordFlagQuestion): boolean {
  const { thresholds } = question;
  if (question.wasOmitted) return true;
  if (question.previousAttempts.length === 0) return question.currentAccuracy < thresholds.firstAttemptWeakWordAccuracy;
  if (question.currentAccuracy >= thresholds.weakWordAccuracy) return false;

  const earlierAttemptsInWindow = question.previousAttempts.slice(-(thresholds.consistencyWindowAttempts - 1));
  let weakAttemptCount = 1; // the current attempt
  for (const earlierAttempt of earlierAttemptsInWindow) {
    const earlierRecord = findSameWordInAttempt(earlierAttempt, question.wordPosition, question.normalizedWord);
    if (earlierRecord && (earlierRecord.wasOmitted || earlierRecord.accuracyScore < thresholds.weakWordAccuracy)) weakAttemptCount++;
  }
  return weakAttemptCount >= thresholds.consistencyMinimumWeakAttempts;
}
