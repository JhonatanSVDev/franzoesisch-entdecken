import {
  mapPronunciationToResult,
  mapWordComparisonToResult,
  shouldOfferContinue,
  type PronunciationWordAssessment,
} from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';

function assessedWord(word: string, accuracyScore: number, errorType: PronunciationWordAssessment['errorType'] = 'None'): PronunciationWordAssessment {
  return { word, accuracyScore, errorType };
}

const allGoodWords = [
  assessedWord('je', 95),
  assessedWord('voudrais', 88),
  assessedWord('une', 90),
  assessedWord('baguette', 97),
  assessedWord("s'il", 85),
  assessedWord('vous', 92),
  assessedWord('plaît', 81),
];

describe('mapPronunciationToResult', () => {
  it('returns perfekt when every word is ≥ 80 and nothing is omitted', () => {
    const guidedResult = mapPronunciationToResult(allGoodWords);
    expect(guidedResult.resultType).toBe('perfekt');
    expect(guidedResult.wordToImprove).toBeNull();
    expect(guidedResult.goodWord).toBe('baguette');
    expect(guidedResult.displayedWords.every((displayedWord) => displayedWord.displayStatus === 'good')).toBe(true);
  });

  it('treats exactly 80 as good', () => {
    expect(mapPronunciationToResult([assessedWord('je', 80)]).resultType).toBe('perfekt');
  });

  it('returns fast with one weak word and names it', () => {
    const wordsWithOneWeak = allGoodWords.map((word) => (word.word === 'voudrais' ? assessedWord('voudrais', 62) : word));
    const guidedResult = mapPronunciationToResult(wordsWithOneWeak);
    expect(guidedResult.resultType).toBe('fast');
    expect(guidedResult.wordToImprove).toBe('voudrais');
    expect(guidedResult.displayedWords[1]).toEqual({ displayWord: 'voudrais', displayStatus: 'improve' });
  });

  it('returns fast with one omission and names the omitted word', () => {
    const wordsWithOmission = allGoodWords.map((word) => (word.word === 'une' ? assessedWord('une', 0, 'Omission') : word));
    const guidedResult = mapPronunciationToResult(wordsWithOmission);
    expect(guidedResult.resultType).toBe('fast');
    expect(guidedResult.wordToImprove).toBe('une');
  });

  it('returns nochmalZusammen with two weak words and picks the lowest accuracy', () => {
    const wordsWithTwoWeak = allGoodWords.map((word) =>
      word.word === 'voudrais' ? assessedWord('voudrais', 70) : word.word === 'plaît' ? assessedWord('plaît', 40) : word,
    );
    const guidedResult = mapPronunciationToResult(wordsWithTwoWeak);
    expect(guidedResult.resultType).toBe('nochmalZusammen');
    expect(guidedResult.wordToImprove).toBe('plaît');
  });

  it('ignores inserted words', () => {
    const guidedResult = mapPronunciationToResult([...allGoodWords, assessedWord('merci', 20, 'Insertion')]);
    expect(guidedResult.resultType).toBe('perfekt');
    expect(guidedResult.displayedWords).toHaveLength(7);
  });

  it('returns nochmalZusammen when nothing was assessed', () => {
    expect(mapPronunciationToResult([]).resultType).toBe('nochmalZusammen');
  });
});

describe('mapWordComparisonToResult', () => {
  const referenceSentence = "Je voudrais une baguette, s'il vous plaît.";

  it('maps a complete transcript to perfekt', () => {
    const guidedResult = mapWordComparisonToResult(compareTranscriptWithReference(referenceSentence, "je voudrais une baguette s'il vous plaît"));
    expect(guidedResult.resultType).toBe('perfekt');
  });

  it('maps one missing word to fast and strips punctuation from it', () => {
    const guidedResult = mapWordComparisonToResult(compareTranscriptWithReference(referenceSentence, "je voudrais une baguette s'il vous"));
    expect(guidedResult.resultType).toBe('fast');
    expect(guidedResult.wordToImprove).toBe('plaît');
  });

  it('maps several missing words to nochmalZusammen', () => {
    const guidedResult = mapWordComparisonToResult(compareTranscriptWithReference(referenceSentence, 'une baguette'));
    expect(guidedResult.resultType).toBe('nochmalZusammen');
    expect(guidedResult.goodWord).toBe('baguette');
  });
});

describe('shouldOfferContinue', () => {
  it('offers continue after a perfect attempt or after three attempts', () => {
    expect(shouldOfferContinue(1, 'perfekt')).toBe(true);
    expect(shouldOfferContinue(2, 'fast')).toBe(false);
    expect(shouldOfferContinue(3, 'nochmalZusammen')).toBe(true);
  });
});
