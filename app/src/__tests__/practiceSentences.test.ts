import { DEFAULT_APP_CONFIG } from '../config/appConfig';
import { practiceSentences } from '../content/spikeContent';
import { buildFunctionWordSet } from '../scoring/functionWords';
import { mapWordComparisonToResult } from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';

const functionWordSet = buildFunctionWordSet(DEFAULT_APP_CONFIG.functionWords);
const maximumDistance = DEFAULT_APP_CONFIG.thresholds.offlineMaximumLevenshteinDistance;

/** Simulates a typical recogniser transcript: lower case, curly apostrophes, no punctuation. */
function simulateRecognizerTranscript(frenchSentence: string): string {
  return frenchSentence.toLowerCase().replace(/'/g, '’').replace(/[.,?!]/g, '');
}

function offlineResult(frenchSentence: string, transcript: string) {
  return mapWordComparisonToResult(compareTranscriptWithReference(frenchSentence, transcript, maximumDistance), functionWordSet);
}

describe.each(practiceSentences.map((practiceSentence) => [practiceSentence.frenchSentence]))('%s', (frenchSentence) => {
  it('is perfekt when read exactly as the recogniser would write it', () => {
    expect(offlineResult(frenchSentence, simulateRecognizerTranscript(frenchSentence)).resultType).toBe('perfekt');
  });

  it('is fast when the last content word is missing', () => {
    const referenceResult = offlineResult(frenchSentence, simulateRecognizerTranscript(frenchSentence));
    const contentPositions = referenceResult.displayedWords
      .map((displayedWord, wordPosition) => (displayedWord.displayStatus === 'good' ? wordPosition : -1))
      .filter((wordPosition) => wordPosition >= 0);
    if (contentPositions.length < 2) return; // a one-content-word sentence cannot be "fast"
    const lastContentPosition = contentPositions[contentPositions.length - 1];
    const spokenWords = simulateRecognizerTranscript(frenchSentence).split(/\s+/).filter(Boolean);
    // sentences split into words the same way when there is no apostrophe; skip the others
    if (spokenWords.length !== referenceResult.displayedWords.length) return;
    const withoutWord = spokenWords.filter((_, wordPosition) => wordPosition !== lastContentPosition).join(' ');
    expect(offlineResult(frenchSentence, withoutWord).resultType).toBe('fast');
  });
});
