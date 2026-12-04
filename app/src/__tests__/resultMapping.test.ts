import { DEFAULT_APP_CONFIG, type ScoringThresholds } from '../practice/appConfig';
import type { AttemptWordRecords } from '../practice/scoring/attemptHistory';
import { buildFunctionWordSet } from '../practice/scoring/functionWords';
import type { PronunciationWordAssessment } from '../practice/scoring/pronunciationTypes';
import { buildReferenceCalibration } from '../practice/scoring/referenceCalibration';
import { mapPronunciationToResult, mapWordComparisonToResult, type PronunciationScoringContext } from '../practice/scoring/resultMapping';
import { compareTranscriptWithReference } from '../practice/scoring/wordComparison';

const thresholds: ScoringThresholds = DEFAULT_APP_CONFIG.thresholds;
const functionWordSet = buildFunctionWordSet(DEFAULT_APP_CONFIG.functionWords);

function assessedWord(word: string, accuracyScore: number, errorType: PronunciationWordAssessment['errorType'] = 'None'): PronunciationWordAssessment {
  return { word, accuracyScore, errorType };
}

function scoringContext(overrides: Partial<PronunciationScoringContext> = {}): PronunciationScoringContext {
  return { thresholds, functionWordSet, previousAttempts: [], referenceCalibration: null, ...overrides };
}

/** "Je voudrais une baguette." – content words: voudrais, baguette. */
function sentenceWords(voudrais: number, baguette: number, je = 95, une = 90): PronunciationWordAssessment[] {
  return [assessedWord('Je', je), assessedWord('voudrais', voudrais), assessedWord('une', une), assessedWord('baguette.', baguette)];
}

function asRecords(words: PronunciationWordAssessment[]): AttemptWordRecords {
  return words.map((word) => ({
    normalizedWord: word.word.toLowerCase().replace(/[^a-zà-ÿ]/g, ''),
    accuracyScore: word.accuracyScore,
    wasOmitted: word.errorType === 'Omission',
  }));
}

describe('mapPronunciationToResult · thresholds (PRD 4.5)', () => {
  it('is perfekt when no content word is flagged and the content mean is ≥ 70', () => {
    const result = mapPronunciationToResult(sentenceWords(88, 97), scoringContext());
    expect(result.resultType).toBe('perfekt');
    expect(result.wordToImprove).toBeNull();
    expect(result.contentMeanAccuracy).toBe(93);
  });

  it('ignores function words: a very low "une" does not lower the result and is shown neutral', () => {
    const result = mapPronunciationToResult(sentenceWords(88, 97, 20, 10), scoringContext());
    expect(result.resultType).toBe('perfekt');
    expect(result.displayedWords.map((displayedWord) => displayedWord.displayStatus)).toEqual(['neutral', 'good', 'neutral', 'good']);
  });

  it('is fast when the content mean is below 70 although nothing is flagged', () => {
    expect(mapPronunciationToResult(sentenceWords(62, 70), scoringContext({ previousAttempts: [] })).resultType).toBe('fast');
  });

  it('first attempt: only flags below 50', () => {
    const result = mapPronunciationToResult(sentenceWords(55, 95), scoringContext());
    expect(result.flaggedContentWordCount).toBe(0);
    const weakResult = mapPronunciationToResult(sentenceWords(45, 95), scoringContext());
    expect(weakResult.resultType).toBe('fast');
    expect(weakResult.wordToImprove).toBe('voudrais');
  });

  it('is nochmalZusammen with two flagged content words', () => {
    expect(mapPronunciationToResult(sentenceWords(30, 40), scoringContext()).resultType).toBe('nochmalZusammen');
  });

  it('always flags an omitted content word and names it', () => {
    const words = [assessedWord('Je', 95), assessedWord('voudrais', 0, 'Omission'), assessedWord('une', 90), assessedWord('baguette.', 97)];
    const result = mapPronunciationToResult(words, scoringContext());
    expect(result.resultType).toBe('fast');
    expect(result.wordToImprove).toBe('voudrais');
  });

  it('strips punctuation from the word to improve and keeps good words for the templates', () => {
    const result = mapPronunciationToResult(sentenceWords(95, 40), scoringContext());
    expect(result.wordToImprove).toBe('baguette');
    expect(result.correctlySpokenWords).toEqual([{ text: 'voudrais', accuracyScore: 95 }]);
  });

  it('returns nochmalZusammen when everything was omitted', () => {
    const words = sentenceWords(0, 0).map((word) => ({ ...word, errorType: 'Omission' as const }));
    expect(mapPronunciationToResult(words, scoringContext()).resultType).toBe('nochmalZusammen');
  });
});

describe('consistency rule: weak in 2 of the last 3 attempts', () => {
  it('does not flag a word that was fine in the previous attempts', () => {
    const previousAttempts = [asRecords(sentenceWords(85, 90)), asRecords(sentenceWords(80, 92))];
    expect(mapPronunciationToResult(sentenceWords(55, 95), scoringContext({ previousAttempts })).flaggedContentWordCount).toBe(0);
  });

  it('flags a word that was also weak in one of the last two attempts', () => {
    const previousAttempts = [asRecords(sentenceWords(85, 90)), asRecords(sentenceWords(52, 92))];
    const result = mapPronunciationToResult(sentenceWords(55, 95), scoringContext({ previousAttempts }));
    expect(result.flaggedContentWordCount).toBe(1);
    expect(result.wordToImprove).toBe('voudrais');
  });

  it('only looks at the window: a weak attempt 3 attempts ago does not count', () => {
    const previousAttempts = [asRecords(sentenceWords(40, 90)), asRecords(sentenceWords(85, 92)), asRecords(sentenceWords(88, 92))];
    expect(mapPronunciationToResult(sentenceWords(55, 95), scoringContext({ previousAttempts })).flaggedContentWordCount).toBe(0);
  });

  it('never flags when the current attempt is fine', () => {
    const previousAttempts = [asRecords(sentenceWords(40, 90)), asRecords(sentenceWords(45, 92))];
    expect(mapPronunciationToResult(sentenceWords(75, 95), scoringContext({ previousAttempts })).flaggedContentWordCount).toBe(0);
  });
});

describe('reference calibration', () => {
  it('never flags a word the reference audio scored below 85', () => {
    const referenceCalibration = buildReferenceCalibration(sentenceWords(70, 98));
    const result = mapPronunciationToResult(sentenceWords(30, 95), scoringContext({ referenceCalibration }));
    expect(result.flaggedContentWordCount).toBe(0);
  });

  it('still flags words the reference scored well', () => {
    const referenceCalibration = buildReferenceCalibration(sentenceWords(95, 98));
    expect(mapPronunciationToResult(sentenceWords(30, 95), scoringContext({ referenceCalibration })).flaggedContentWordCount).toBe(1);
  });

  it('does not exempt omissions', () => {
    const referenceCalibration = buildReferenceCalibration(sentenceWords(70, 98));
    const words = [assessedWord('Je', 95), assessedWord('voudrais', 0, 'Omission'), assessedWord('une', 90), assessedWord('baguette.', 97)];
    expect(mapPronunciationToResult(words, scoringContext({ referenceCalibration })).flaggedContentWordCount).toBe(1);
  });
});

describe('mapWordComparisonToResult (offline, basic mode)', () => {
  const offline = (reference: string, transcript: string) =>
    mapWordComparisonToResult(compareTranscriptWithReference(reference, transcript, thresholds.offlineMaximumLevenshteinDistance), functionWordSet);

  it('is perfekt when every content word was recognised', () => {
    expect(offline('Je voudrais une baguette.', 'je voudrais une baguette').resultType).toBe('perfekt');
  });

  it('does not lower the result for a missing function word', () => {
    const result = offline('Je voudrais une baguette.', 'je voudrais baguette');
    expect(result.resultType).toBe('perfekt');
    expect(result.displayedWords[2]?.displayStatus).toBe('neutral');
  });

  it('tolerates a Levenshtein distance of 1 (recogniser spelling)', () => {
    expect(offline('Je voudrais une baguette.', 'je voudrai une baguette').resultType).toBe('perfekt');
  });

  it('is fast with one missing content word and nochmalZusammen with two', () => {
    expect(offline('Je voudrais une baguette.', 'je voudrais une').resultType).toBe('fast');
    expect(offline('Je voudrais une baguette.', 'je une').resultType).toBe('nochmalZusammen');
  });

  it('gives template words a score of 100 offline', () => {
    expect(offline('Je voudrais une baguette.', 'je voudrais une').correctlySpokenWords).toEqual([{ text: 'voudrais', accuracyScore: 100 }]);
  });
});
