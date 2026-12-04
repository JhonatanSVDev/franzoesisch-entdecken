export type PronunciationErrorType = 'None' | 'Mispronunciation' | 'Omission' | 'Insertion';

/**
 * Azure gives phoneme names only for en-US; for fr-FR only the score and the position in the word.
 * Syllables carry their spelling (grapheme), e.g. "vou" / "drais".
 */
export interface PhonemeAssessment {
  positionInWord: number;
  accuracyScore: number;
}

export interface SyllableAssessment {
  grapheme: string;
  accuracyScore: number;
}

/** One word as returned by the Worker's /assess-scripted endpoint. */
export interface PronunciationWordAssessment {
  word: string;
  accuracyScore: number;
  errorType: PronunciationErrorType;
  phonemes?: PhonemeAssessment[];
  syllables?: SyllableAssessment[];
}

/** Reference words only (Azure "Insertion" words are extra words the learner added). */
export function selectReferenceWords(assessedWords: readonly PronunciationWordAssessment[]): PronunciationWordAssessment[] {
  return assessedWords.filter((assessedWord) => assessedWord.errorType !== 'Insertion');
}
