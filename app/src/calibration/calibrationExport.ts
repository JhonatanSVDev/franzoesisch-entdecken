/**
 * Calibration data (spike only): the Azure result of the reference audio of a sentence and every
 * online attempt, word by word with phoneme scores (by position: Azure gives no phoneme names for
 * fr-FR) and syllable scores (with their spelling). Exported as a JSON file through the Android
 * share menu to compare reference vs. learner and tune the thresholds.
 */
import type { PronunciationWordAssessment } from '../scoring/pronunciationTypes';

export interface CalibrationAssessment {
  assessedAt: string;
  phonemeDetailAvailable: boolean;
  transcript: string;
  words: PronunciationWordAssessment[];
}

export interface SentenceCalibration {
  referenceAssessment: CalibrationAssessment | null;
  /** The voice whose audio was assessed as reference. */
  referenceVoice: string | null;
  attempts: CalibrationAssessment[];
}

export const EMPTY_SENTENCE_CALIBRATION: SentenceCalibration = { referenceAssessment: null, referenceVoice: null, attempts: [] };
export const MAXIMUM_STORED_CALIBRATION_ATTEMPTS = 30;

interface ExportedWord {
  word: string;
  accuracyScore: number;
  errorType: string;
  /** Phoneme scores in order (positionInWord is 1-based). */
  phonemes: { positionInWord: number; accuracyScore: number }[];
  syllables: { grapheme: string; accuracyScore: number }[];
}

function exportWords(words: readonly PronunciationWordAssessment[]): ExportedWord[] {
  return words.map((assessedWord) => ({
    word: assessedWord.word,
    accuracyScore: assessedWord.accuracyScore,
    errorType: assessedWord.errorType,
    phonemes: (assessedWord.phonemes ?? []).map((phoneme) => ({ positionInWord: phoneme.positionInWord, accuracyScore: phoneme.accuracyScore })),
    syllables: (assessedWord.syllables ?? []).map((syllable) => ({ grapheme: syllable.grapheme, accuracyScore: syllable.accuracyScore })),
  }));
}

export function buildCalibrationExport(frenchSentence: string, sentenceCalibration: SentenceCalibration, exportedAt: Date) {
  const referenceScoreByPosition = sentenceCalibration.referenceAssessment?.words.filter((assessedWord) => assessedWord.errorType !== 'Insertion') ?? [];
  return {
    format: 'franzoesisch-entdecken-calibration/v1',
    sentence: frenchSentence,
    exportedAt: exportedAt.toISOString(),
    reference: sentenceCalibration.referenceAssessment
      ? {
          voice: sentenceCalibration.referenceVoice,
          assessedAt: sentenceCalibration.referenceAssessment.assessedAt,
          phonemeDetailAvailable: sentenceCalibration.referenceAssessment.phonemeDetailAvailable,
          transcript: sentenceCalibration.referenceAssessment.transcript,
          words: exportWords(sentenceCalibration.referenceAssessment.words),
        }
      : null,
    attempts: sentenceCalibration.attempts.map((attempt, attemptIndex) => ({
      attemptNumber: attemptIndex + 1,
      assessedAt: attempt.assessedAt,
      phonemeDetailAvailable: attempt.phonemeDetailAvailable,
      transcript: attempt.transcript,
      words: exportWords(attempt.words).map((exportedWord, wordIndex) => ({
        ...exportedWord,
        referenceAccuracyScore: referenceScoreByPosition[wordIndex]?.accuracyScore ?? null,
      })),
    })),
  };
}

export function appendCalibrationAttempt(sentenceCalibration: SentenceCalibration, newAttempt: CalibrationAssessment): SentenceCalibration {
  return { ...sentenceCalibration, attempts: [...sentenceCalibration.attempts, newAttempt].slice(-MAXIMUM_STORED_CALIBRATION_ATTEMPTS) };
}
