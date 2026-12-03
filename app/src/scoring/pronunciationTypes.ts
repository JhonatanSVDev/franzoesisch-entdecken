export type PronunciationErrorType = 'None' | 'Mispronunciation' | 'Omission' | 'Insertion';

/** One phoneme of a word (calibration detail from Azure, IPA when available). */
export interface PhonemeAssessment {
  expectedPhoneme: string;
  accuracyScore: number;
  heardPhoneme: string | null;
  alternatives: { phoneme: string; score: number }[];
}

/** One word as returned by the Worker's /assess-scripted endpoint. */
export interface PronunciationWordAssessment {
  word: string;
  accuracyScore: number;
  errorType: PronunciationErrorType;
  phonemes?: PhonemeAssessment[];
}

/** Reference words only (Azure "Insertion" words are extra words the learner added). */
export function selectReferenceWords(assessedWords: readonly PronunciationWordAssessment[]): PronunciationWordAssessment[] {
  return assessedWords.filter((assessedWord) => assessedWord.errorType !== 'Insertion');
}
