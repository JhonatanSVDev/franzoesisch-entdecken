import { practiceSentences } from '../content/spikeContent';
import { mapWordComparisonToResult } from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';

/** Simulates a typical recogniser transcript: lower case, curly apostrophes, no punctuation. */
function simulateRecognizerTranscript(frenchSentence: string): string {
  return frenchSentence.toLowerCase().replace(/'/g, '’').replace(/[.,?!]/g, '');
}

describe.each(practiceSentences.map((practiceSentence) => [practiceSentence.frenchSentence]))('%s', (frenchSentence) => {
  it('is perfekt when read exactly as the recogniser would write it', () => {
    const comparison = compareTranscriptWithReference(frenchSentence, simulateRecognizerTranscript(frenchSentence));
    expect(mapWordComparisonToResult(comparison).resultType).toBe('perfekt');
  });

  it('is fast when the last word is missing', () => {
    const spokenWords = simulateRecognizerTranscript(frenchSentence).split(/\s+/).filter(Boolean);
    const withoutLastWord = spokenWords.slice(0, -1).join(' ');
    expect(mapWordComparisonToResult(compareTranscriptWithReference(frenchSentence, withoutLastWord)).resultType).toBe('fast');
  });
});
