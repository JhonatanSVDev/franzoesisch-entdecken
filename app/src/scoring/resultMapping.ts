import { feedbackThresholds } from './feedbackThresholds';
import type { WordComparisonResult } from './wordComparison';

export type FeedbackResultType = 'perfekt' | 'fast' | 'nochmalZusammen';
export type WordDisplayStatus = 'good' | 'improve';

export type PronunciationErrorType = 'None' | 'Mispronunciation' | 'Omission' | 'Insertion';

/** One word as returned by the Worker's /assess-scripted endpoint. */
export interface PronunciationWordAssessment {
  word: string;
  accuracyScore: number;
  errorType: PronunciationErrorType;
}

export interface DisplayedWord {
  displayWord: string;
  displayStatus: WordDisplayStatus;
}

export interface GuidedSentenceResult {
  resultType: FeedbackResultType;
  displayedWords: DisplayedWord[];
  /** A word that went well, to praise by name. */
  goodWord: string | null;
  /** The single word to practise (lowest accuracy, or the omitted one). */
  wordToImprove: string | null;
}

function chooseGoodWord(candidateWords: readonly string[]): string | null {
  // Prefer a "real" word over tiny ones like "je" or "s'il" when praising.
  const longerWord = candidateWords.find((candidateWord) => candidateWord.replace(/[^\p{L}]/gu, '').length >= 4);
  return longerWord ?? candidateWords[0] ?? null;
}

function stripTrailingPunctuation(displayWord: string): string {
  return displayWord.replace(/[.,!?;:…»«"]+$/u, '').replace(/^[«"]+/u, '');
}

/** Online guided sentence: Azure pronunciation scores → perfekt / fast / nochmalZusammen. */
export function mapPronunciationToResult(assessedWords: readonly PronunciationWordAssessment[]): GuidedSentenceResult {
  const referenceWords = assessedWords.filter((assessedWord) => assessedWord.errorType !== 'Insertion');
  if (referenceWords.length === 0) {
    return { resultType: 'nochmalZusammen', displayedWords: [], goodWord: null, wordToImprove: null };
  }

  const isWeakWord = (assessedWord: PronunciationWordAssessment): boolean =>
    assessedWord.errorType === 'Omission' ||
    assessedWord.errorType === 'Mispronunciation' ||
    assessedWord.accuracyScore < feedbackThresholds.minimumGoodWordAccuracy;

  const weakWords = referenceWords.filter(isWeakWord);
  const omittedWords = weakWords.filter((assessedWord) => assessedWord.errorType === 'Omission');

  let resultType: FeedbackResultType;
  if (weakWords.length === 0) resultType = 'perfekt';
  else if (weakWords.length <= feedbackThresholds.maximumWeakWordsForFast) resultType = 'fast';
  else resultType = 'nochmalZusammen';

  const lowestAccuracyWord = [...weakWords].sort((firstWord, secondWord) => firstWord.accuracyScore - secondWord.accuracyScore)[0];
  const wordToImprove = omittedWords[0] ?? lowestAccuracyWord;
  const wellPronouncedWords = [...referenceWords]
    .filter((assessedWord) => !isWeakWord(assessedWord))
    .sort((firstWord, secondWord) => secondWord.accuracyScore - firstWord.accuracyScore)
    .map((assessedWord) => stripTrailingPunctuation(assessedWord.word));

  return {
    resultType,
    displayedWords: referenceWords.map((assessedWord) => ({
      displayWord: assessedWord.word,
      displayStatus: isWeakWord(assessedWord) ? 'improve' : 'good',
    })),
    goodWord: chooseGoodWord(wellPronouncedWords),
    wordToImprove: wordToImprove ? stripTrailingPunctuation(wordToImprove.word) : null,
  };
}

/** Offline guided sentence: only spoken vs. missing words are known. */
export function mapWordComparisonToResult(wordComparison: WordComparisonResult): GuidedSentenceResult {
  const { referenceWords } = wordComparison;
  const missingWords = referenceWords.filter((referenceWord) => !referenceWord.wasSpoken);
  const spokenWords = referenceWords.filter((referenceWord) => referenceWord.wasSpoken);

  let resultType: FeedbackResultType;
  if (spokenWords.length === 0) resultType = 'nochmalZusammen';
  else if (missingWords.length === 0) resultType = 'perfekt';
  else if (missingWords.length <= feedbackThresholds.maximumWeakWordsForFast) resultType = 'fast';
  else resultType = 'nochmalZusammen';

  const longestSpokenFirst = [...spokenWords]
    .sort((firstWord, secondWord) => secondWord.normalizedWord.length - firstWord.normalizedWord.length)
    .map((referenceWord) => stripTrailingPunctuation(referenceWord.displayWord));

  return {
    resultType,
    displayedWords: referenceWords.map((referenceWord) => ({
      displayWord: referenceWord.displayWord,
      displayStatus: referenceWord.wasSpoken ? 'good' : 'improve',
    })),
    goodWord: chooseGoodWord(longestSpokenFirst),
    wordToImprove: missingWords[0] ? stripTrailingPunctuation(missingWords[0].displayWord) : null,
  };
}

export function shouldOfferContinue(attemptCount: number, latestResultType: FeedbackResultType | null): boolean {
  return latestResultType === 'perfekt' || attemptCount >= feedbackThresholds.attemptsBeforeOfferingContinue;
}
