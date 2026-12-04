/**
 * Turns an attempt into Perfekt / Fast / Nochmal zusammen (PRD 4.5):
 * - only content words count; function words never lower the result and are shown in grey;
 * - Perfekt: no flagged content word and mean content-word accuracy ≥ 70;
 * - Fast: at most one flagged content word (below 60 consistently, or omitted);
 * - Nochmal zusammen: the rest (or nothing recognisable).
 * "Flagged" applies the consistency rule (attemptHistory.ts) and reference calibration
 * (referenceCalibration.ts), so a word is only marked orange when Azure is reliably unhappy with it.
 */
import type { ScoringThresholds } from '../config/appConfig';
import type { ScoredWord } from '../feedback/feedbackTemplates';
import { isWordConsistentlyWeak, normalizeAssessedWord, type AttemptWordRecords } from './attemptHistory';
import { isFunctionWord } from './functionWords';
import { selectReferenceWords, type PronunciationWordAssessment } from './pronunciationTypes';
import { isWordExemptByCalibration, type ReferenceWordScore } from './referenceCalibration';
import type { WordComparisonResult } from './wordComparison';

export type GuidedResultType = 'perfekt' | 'fast' | 'nochmalZusammen';
/** neutral = function word (grey): neither praised nor flagged. */
export type WordDisplayStatus = 'good' | 'improve' | 'neutral';

export interface DisplayedWord {
  displayWord: string;
  displayStatus: WordDisplayStatus;
}

export interface GuidedSentenceResult {
  resultType: GuidedResultType;
  displayedWords: DisplayedWord[];
  /** Content words that went well, with their score (offline: 100), for the template placeholders. */
  correctlySpokenWords: ScoredWord[];
  /** The single word to practise (omitted first, then the lowest accuracy), or null. */
  wordToImprove: string | null;
  /** Mean accuracy of the content words (online only), for the debug panel. */
  contentMeanAccuracy: number | null;
  flaggedContentWordCount: number;
}

export interface PronunciationScoringContext {
  thresholds: ScoringThresholds;
  functionWordSet: ReadonlySet<string>;
  /** Earlier online attempts of this sentence, oldest first (current excluded). */
  previousAttempts: readonly AttemptWordRecords[];
  referenceCalibration: readonly ReferenceWordScore[] | null;
}

export function stripSurroundingPunctuation(displayWord: string): string {
  return displayWord.replace(/[.,!?;:…»«"]+$/u, '').replace(/^[«"¿¡]+/u, '');
}

function decideResultType(flaggedCount: number, meanAccuracy: number, perfektMeanAccuracy: number): GuidedResultType {
  if (flaggedCount === 0 && meanAccuracy >= perfektMeanAccuracy) return 'perfekt';
  if (flaggedCount <= 1) return 'fast';
  return 'nochmalZusammen';
}

const NOTHING_RECOGNISED: GuidedSentenceResult = {
  resultType: 'nochmalZusammen',
  displayedWords: [],
  correctlySpokenWords: [],
  wordToImprove: null,
  contentMeanAccuracy: null,
  flaggedContentWordCount: 0,
};

/** Online guided sentence: Azure pronunciation scores per word. */
export function mapPronunciationToResult(
  assessedWords: readonly PronunciationWordAssessment[],
  scoringContext: PronunciationScoringContext,
): GuidedSentenceResult {
  const referenceWords = selectReferenceWords(assessedWords);
  if (referenceWords.length === 0 || referenceWords.every((assessedWord) => assessedWord.errorType === 'Omission')) {
    return { ...NOTHING_RECOGNISED, displayedWords: referenceWords.map((assessedWord) => ({ displayWord: assessedWord.word, displayStatus: 'improve' })) };
  }

  const { thresholds, functionWordSet } = scoringContext;
  const hasAnyContentWord = referenceWords.some((assessedWord) => !isFunctionWord(assessedWord.word, functionWordSet));
  const wordAnalyses = referenceWords.map((assessedWord, wordPosition) => {
    const normalizedWord = normalizeAssessedWord(assessedWord.word);
    const isContentWord = !hasAnyContentWord || !isFunctionWord(assessedWord.word, functionWordSet);
    const wasOmitted = assessedWord.errorType === 'Omission';
    const isExempt =
      !wasOmitted &&
      isWordExemptByCalibration(wordPosition, normalizedWord, scoringContext.referenceCalibration, thresholds.referenceCalibrationMinimumAccuracy);
    const isFlagged =
      isContentWord &&
      !isExempt &&
      isWordConsistentlyWeak({
        wordPosition,
        normalizedWord,
        currentAccuracy: assessedWord.accuracyScore,
        wasOmitted,
        previousAttempts: scoringContext.previousAttempts,
        thresholds,
      });
    return { assessedWord, isContentWord, wasOmitted, isFlagged };
  });

  const contentAnalyses = wordAnalyses.filter((wordAnalysis) => wordAnalysis.isContentWord);
  const contentMeanAccuracy =
    contentAnalyses.reduce((accuracySum, wordAnalysis) => accuracySum + (wordAnalysis.wasOmitted ? 0 : wordAnalysis.assessedWord.accuracyScore), 0) /
    Math.max(contentAnalyses.length, 1);
  const flaggedAnalyses = contentAnalyses.filter((wordAnalysis) => wordAnalysis.isFlagged);
  const omittedFlagged = flaggedAnalyses.find((wordAnalysis) => wordAnalysis.wasOmitted);
  const lowestFlagged = [...flaggedAnalyses].sort(
    (firstAnalysis, secondAnalysis) => firstAnalysis.assessedWord.accuracyScore - secondAnalysis.assessedWord.accuracyScore,
  )[0];
  const wordToImproveAnalysis = omittedFlagged ?? lowestFlagged;

  return {
    resultType: decideResultType(flaggedAnalyses.length, contentMeanAccuracy, thresholds.perfektMeanAccuracy),
    displayedWords: wordAnalyses.map((wordAnalysis) => ({
      displayWord: wordAnalysis.assessedWord.word,
      displayStatus: !wordAnalysis.isContentWord ? 'neutral' : wordAnalysis.isFlagged ? 'improve' : 'good',
    })),
    correctlySpokenWords: contentAnalyses
      .filter((wordAnalysis) => !wordAnalysis.isFlagged && !wordAnalysis.wasOmitted)
      .map((wordAnalysis) => ({ text: stripSurroundingPunctuation(wordAnalysis.assessedWord.word), accuracyScore: wordAnalysis.assessedWord.accuracyScore })),
    wordToImprove: wordToImproveAnalysis ? stripSurroundingPunctuation(wordToImproveAnalysis.assessedWord.word) : null,
    contentMeanAccuracy: Math.round(contentMeanAccuracy),
    flaggedContentWordCount: flaggedAnalyses.length,
  };
}

/** Offline guided sentence: only spoken vs. missing words are known (basic mode). */
export function mapWordComparisonToResult(wordComparison: WordComparisonResult, functionWordSet: ReadonlySet<string>): GuidedSentenceResult {
  const { referenceWords } = wordComparison;
  const hasAnyContentWord = referenceWords.some((referenceWord) => !isFunctionWord(referenceWord.displayWord, functionWordSet));
  const isContentWord = (displayWord: string) => !hasAnyContentWord || !isFunctionWord(displayWord, functionWordSet);
  const contentWords = referenceWords.filter((referenceWord) => isContentWord(referenceWord.displayWord));
  const missingContentWords = contentWords.filter((referenceWord) => !referenceWord.wasSpoken);
  const spokenContentWords = contentWords.filter((referenceWord) => referenceWord.wasSpoken);

  let resultType: GuidedResultType;
  if (spokenContentWords.length === 0) resultType = 'nochmalZusammen';
  else if (missingContentWords.length === 0) resultType = 'perfekt';
  else if (missingContentWords.length === 1) resultType = 'fast';
  else resultType = 'nochmalZusammen';

  return {
    resultType,
    displayedWords: referenceWords.map((referenceWord) => ({
      displayWord: referenceWord.displayWord,
      displayStatus: !isContentWord(referenceWord.displayWord) ? 'neutral' : referenceWord.wasSpoken ? 'good' : 'improve',
    })),
    // Basic mode has no scores: recognised = 100 (see ScoredWord in feedbackTemplates.ts).
    correctlySpokenWords: spokenContentWords.map((referenceWord) => ({ text: stripSurroundingPunctuation(referenceWord.displayWord), accuracyScore: 100 })),
    wordToImprove: missingContentWords[0] ? stripSurroundingPunctuation(missingContentWords[0].displayWord) : null,
    contentMeanAccuracy: null,
    flaggedContentWordCount: missingContentWords.length,
  };
}
