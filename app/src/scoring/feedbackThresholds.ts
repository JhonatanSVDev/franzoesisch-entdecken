/**
 * Calibration knobs for the guided-sentence feedback. Adjust after listening tests
 * (see the manual checklist in the README).
 */
export const feedbackThresholds = {
  /** A word with an Azure accuracy score at or above this counts as "well pronounced". */
  minimumGoodWordAccuracy: 80,
  /** "fast" allows at most this many weak-or-missing words in total. */
  maximumWeakWordsForFast: 1,
  /** After this many attempts on one card, offer "Weiter" with praise. */
  attemptsBeforeOfferingContinue: 3,
  /** Offline open answer: minimum number of recognised words for generic praise. */
  minimumWordsForOfflineOpenAnswer: 2,
} as const;
