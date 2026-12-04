import { DEFAULT_APP_CONFIG, mergeAppConfig } from '../practice/appConfig';
import { buildFunctionWordSet, isFunctionWord } from '../practice/scoring/functionWords';
import { areWordsCloseEnough, computeLevenshteinDistance } from '../practice/scoring/levenshtein';
import { compareTranscriptWithReference } from '../practice/scoring/wordComparison';

describe('levenshtein', () => {
  it('computes edit distances', () => {
    expect(computeLevenshteinDistance('parc', 'parce')).toBe(1);
    expect(computeLevenshteinDistance('et', 'est')).toBe(1);
    expect(computeLevenshteinDistance('chat', 'chien')).toBe(3);
    expect(computeLevenshteinDistance('', 'abc')).toBe(3);
  });

  it('accepts distance ≤ maximum only', () => {
    expect(areWordsCloseEnough('voudrais', 'voudrai', 1)).toBe(true);
    expect(areWordsCloseEnough('voudrais', 'voudra', 1)).toBe(false);
    expect(areWordsCloseEnough('voudrais', 'voudrai', 0)).toBe(false);
  });

  it('compares after normalization (accents, apostrophes, case)', () => {
    const comparison = compareTranscriptWithReference("S'il vous plaît.", 's’il vous plait', 0);
    expect(comparison.referenceWords.every((referenceWord) => referenceWord.wasSpoken)).toBe(true);
  });
});

describe('function words', () => {
  const functionWordSet = buildFunctionWordSet(DEFAULT_APP_CONFIG.functionWords);
  it('recognises articles and pronouns, with or without accents', () => {
    expect(isFunctionWord('Je', functionWordSet)).toBe(true);
    expect(isFunctionWord('une', functionWordSet)).toBe(true);
    expect(isFunctionWord('à', functionWordSet)).toBe(true);
    expect(isFunctionWord('baguette', functionWordSet)).toBe(false);
  });
});

describe('mergeAppConfig', () => {
  it('falls back to the defaults for invalid input', () => {
    expect(mergeAppConfig(null)).toEqual(DEFAULT_APP_CONFIG);
    expect(mergeAppConfig('nonsense')).toEqual(DEFAULT_APP_CONFIG);
  });

  it('takes valid remote values and ignores invalid ones', () => {
    const merged = mergeAppConfig({
      configVersion: 3,
      thresholds: { weakWordAccuracy: 55, perfektMeanAccuracy: 'high', unknownThreshold: 1 },
      functionWords: ['le', 'la'],
      voices: { claire: 'fr-FR-VivienneMultilingualNeural', narrator: 42 },
    });
    expect(merged.configVersion).toBe(3);
    expect(merged.thresholds.weakWordAccuracy).toBe(55);
    expect(merged.thresholds.perfektMeanAccuracy).toBe(DEFAULT_APP_CONFIG.thresholds.perfektMeanAccuracy);
    expect(merged.thresholds).not.toHaveProperty('unknownThreshold');
    expect(merged.functionWords).toEqual(['le', 'la']);
    expect(merged.voices).toEqual({ claire: 'fr-FR-VivienneMultilingualNeural', narrator: DEFAULT_APP_CONFIG.voices.narrator });
  });
});
