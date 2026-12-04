/**
 * Scoring thresholds and function words (PRD 4.5). The Worker serves the same shape at GET /config
 * so they can be tuned during the pilot without a new APK; these defaults are used until the remote
 * config (or its local cache) is available, and whenever the app is offline.
 */
export interface ScoringThresholds {
  /** A content word below this accuracy counts as weak. */
  weakWordAccuracy: number;
  /** Perfekt also needs the mean content-word accuracy to reach this. */
  perfektMeanAccuracy: number;
  /** On the first attempt of a sentence a word is only flagged below this. */
  firstAttemptWeakWordAccuracy: number;
  /** Consistency rule: flagged only if weak in at least consistencyMinimumWeakAttempts of the last consistencyWindowAttempts. */
  consistencyWindowAttempts: number;
  consistencyMinimumWeakAttempts: number;
  /** If the reference (model) audio scores below this on a word, that word is never flagged. */
  referenceCalibrationMinimumAccuracy: number;
  /** Offline comparison tolerates this Levenshtein distance per word after normalization. */
  offlineMaximumLevenshteinDistance: number;
  attemptsBeforeOfferingContinue: number;
  minimumWordsForOfflineOpenAnswer: number;
}

export interface AppConfig {
  configVersion: number;
  thresholds: ScoringThresholds;
  /** Normalized (no accents/apostrophes) is not required: they are normalized when compared. */
  functionWords: readonly string[];
  voices: { claire: string; narrator: string };
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  configVersion: 1,
  thresholds: {
    weakWordAccuracy: 60,
    perfektMeanAccuracy: 70,
    firstAttemptWeakWordAccuracy: 50,
    consistencyWindowAttempts: 3,
    consistencyMinimumWeakAttempts: 2,
    referenceCalibrationMinimumAccuracy: 85,
    offlineMaximumLevenshteinDistance: 1,
    attemptsBeforeOfferingContinue: 3,
    minimumWordsForOfflineOpenAnswer: 2,
  },
  functionWords: [
    'ce', 'c', 'un', 'une', 'le', 'la', 'les', 'l', 'de', 'd', 'du', 'des', 'au', 'aux',
    'je', 'j', 'tu', 'il', 'on', 'et', 'à', 'a', 'en', 'y', 'ne', 'n', 'se', 's', 'me', 'm', 'te', 't', 'qu',
  ],
  voices: { claire: 'fr-FR-DeniseNeural', narrator: 'fr-FR-HenriNeural' },
};

function isPlainObject(candidateValue: unknown): candidateValue is Record<string, unknown> {
  return typeof candidateValue === 'object' && candidateValue !== null && !Array.isArray(candidateValue);
}

/**
 * Merges a remote/cached config over the defaults, keeping only well-typed values, so a broken
 * response can never break scoring.
 */
export function mergeAppConfig(candidateConfig: unknown): AppConfig {
  if (!isPlainObject(candidateConfig)) return DEFAULT_APP_CONFIG;
  const thresholds: ScoringThresholds = { ...DEFAULT_APP_CONFIG.thresholds };
  if (isPlainObject(candidateConfig.thresholds)) {
    for (const thresholdName of Object.keys(thresholds) as (keyof ScoringThresholds)[]) {
      const thresholdValue = candidateConfig.thresholds[thresholdName];
      if (typeof thresholdValue === 'number' && Number.isFinite(thresholdValue)) thresholds[thresholdName] = thresholdValue;
    }
  }
  const functionWords =
    Array.isArray(candidateConfig.functionWords) && candidateConfig.functionWords.every((word) => typeof word === 'string')
      ? (candidateConfig.functionWords as string[])
      : DEFAULT_APP_CONFIG.functionWords;
  const voices = { ...DEFAULT_APP_CONFIG.voices };
  if (isPlainObject(candidateConfig.voices)) {
    if (typeof candidateConfig.voices.claire === 'string') voices.claire = candidateConfig.voices.claire;
    if (typeof candidateConfig.voices.narrator === 'string') voices.narrator = candidateConfig.voices.narrator;
  }
  return {
    configVersion: typeof candidateConfig.configVersion === 'number' ? candidateConfig.configVersion : DEFAULT_APP_CONFIG.configVersion,
    thresholds,
    functionWords,
    voices,
  };
}
