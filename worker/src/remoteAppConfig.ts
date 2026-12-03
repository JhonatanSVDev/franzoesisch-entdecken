/**
 * GET /config — thresholds and the function-word list (PRD 4.5), so they can be tuned without a new
 * APK. The app keeps a local cache and its own defaults (same values) when offline.
 * Optional override: the APP_CONFIG_OVERRIDES variable holds JSON like {"thresholds":{"weakWordAccuracy":55}}.
 */
import { DEFAULT_CHARACTER_VOICES } from './azureTextToSpeech';
import type { WorkerEnvironment } from './workerEnvironment';

export interface ScoringThresholds {
  /** A content word below this accuracy counts as weak. */
  weakWordAccuracy: number;
  /** Perfekt also needs the mean content-word accuracy to reach this. */
  perfektMeanAccuracy: number;
  /** On the first attempt of a sentence a word is only flagged below this. */
  firstAttemptWeakWordAccuracy: number;
  /** Consistency rule: flagged only if weak in at least … of the last … attempts. */
  consistencyWindowAttempts: number;
  consistencyMinimumWeakAttempts: number;
  /** If the reference (model) audio scores below this on a word, that word is never flagged. */
  referenceCalibrationMinimumAccuracy: number;
  /** Offline comparison tolerates this Levenshtein distance per word after normalization. */
  offlineMaximumLevenshteinDistance: number;
  attemptsBeforeOfferingContinue: number;
  minimumWordsForOfflineOpenAnswer: number;
}

export interface RemoteAppConfig {
  configVersion: number;
  thresholds: ScoringThresholds;
  functionWords: string[];
  voices: { claire: string; narrator: string };
}

export const DEFAULT_SCORING_THRESHOLDS: ScoringThresholds = {
  weakWordAccuracy: 60,
  perfektMeanAccuracy: 70,
  firstAttemptWeakWordAccuracy: 50,
  consistencyWindowAttempts: 3,
  consistencyMinimumWeakAttempts: 2,
  referenceCalibrationMinimumAccuracy: 85,
  offlineMaximumLevenshteinDistance: 1,
  attemptsBeforeOfferingContinue: 3,
  minimumWordsForOfflineOpenAnswer: 2,
};

/** Articles, pronouns and particles (≤ 3 letters). Elided forms (l', d', j'…) appear without apostrophe. */
export const DEFAULT_FUNCTION_WORDS: readonly string[] = [
  'ce', 'c', 'un', 'une', 'le', 'la', 'les', 'l', 'de', 'd', 'du', 'des', 'au', 'aux',
  'je', 'j', 'tu', 'il', 'on', 'et', 'à', 'a', 'en', 'y', 'ne', 'n', 'se', 's', 'me', 'm', 'te', 't', 'qu',
];

function isPlainObject(candidateValue: unknown): candidateValue is Record<string, unknown> {
  return typeof candidateValue === 'object' && candidateValue !== null && !Array.isArray(candidateValue);
}

export function buildRemoteAppConfig(environment: Pick<WorkerEnvironment, 'APP_CONFIG_OVERRIDES' | 'TTS_VOICE_CLAIRE' | 'TTS_VOICE_NARRATOR'>): RemoteAppConfig {
  const thresholds: ScoringThresholds = { ...DEFAULT_SCORING_THRESHOLDS };
  let functionWords = [...DEFAULT_FUNCTION_WORDS];
  if (environment.APP_CONFIG_OVERRIDES) {
    try {
      const overrides: unknown = JSON.parse(environment.APP_CONFIG_OVERRIDES);
      if (isPlainObject(overrides)) {
        if (isPlainObject(overrides.thresholds)) {
          for (const [thresholdName, thresholdValue] of Object.entries(overrides.thresholds)) {
            if (thresholdName in thresholds && typeof thresholdValue === 'number' && Number.isFinite(thresholdValue)) {
              thresholds[thresholdName as keyof ScoringThresholds] = thresholdValue;
            }
          }
        }
        if (Array.isArray(overrides.functionWords) && overrides.functionWords.every((word) => typeof word === 'string')) {
          functionWords = overrides.functionWords as string[];
        }
      }
    } catch {
      // invalid override JSON → defaults
    }
  }
  return {
    configVersion: 1,
    thresholds,
    functionWords,
    voices: {
      claire: environment.TTS_VOICE_CLAIRE || DEFAULT_CHARACTER_VOICES.claire,
      narrator: environment.TTS_VOICE_NARRATOR || DEFAULT_CHARACTER_VOICES.narrator,
    },
  };
}
