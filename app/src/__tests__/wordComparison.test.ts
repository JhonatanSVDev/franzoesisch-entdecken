import { compareTranscriptWithReference } from '../practice/scoring/wordComparison';

const referenceSentence = "Je voudrais une baguette, s'il vous plaît.";

function spokenFlags(transcript: string): boolean[] {
  return compareTranscriptWithReference(referenceSentence, transcript).referenceWords.map((referenceWord) => referenceWord.wasSpoken);
}

describe('compareTranscriptWithReference', () => {
  it('marks every word as spoken for a perfect transcript, ignoring case, accents and punctuation', () => {
    expect(spokenFlags('je voudrais une baguette s’il vous plait')).toEqual([true, true, true, true, true, true, true]);
  });

  it('marks a single missing word without shifting the rest', () => {
    expect(spokenFlags("Je voudrais baguette s'il vous plaît")).toEqual([true, true, false, true, true, true, true]);
  });

  it('reports extra words separately', () => {
    const comparison = compareTranscriptWithReference(referenceSentence, "Bonjour je voudrais une baguette s'il vous plaît merci");
    expect(comparison.referenceWords.every((referenceWord) => referenceWord.wasSpoken)).toBe(true);
    expect(comparison.extraSpokenWords).toEqual(['Bonjour', 'merci']);
  });

  it('handles a replaced word', () => {
    expect(spokenFlags("Je veux une baguette s'il vous plaît")).toEqual([true, false, true, true, true, true, true]);
  });

  it('handles an empty transcript', () => {
    expect(spokenFlags('')).toEqual([false, false, false, false, false, false, false]);
  });

  it('keeps display words from the reference', () => {
    const comparison = compareTranscriptWithReference(referenceSentence, 'je voudrais');
    expect(comparison.referenceWords.map((referenceWord) => referenceWord.displayWord)).toEqual([
      'Je', 'voudrais', 'une', 'baguette,', "s'il", 'vous', 'plaît.',
    ]);
  });
});
