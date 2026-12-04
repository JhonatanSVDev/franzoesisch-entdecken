import { countSpokenWords, normalizeFrenchText, splitSentenceIntoWords } from '../practice/scoring/textNormalization';

describe('normalizeFrenchText', () => {
  it('lower-cases and removes accents and punctuation', () => {
    expect(normalizeFrenchText("Je voudrais une baguette, s'il vous plaît.")).toBe('je voudrais une baguette sil vous plait');
  });

  it('treats every apostrophe variant the same', () => {
    expect(normalizeFrenchText("s'il")).toBe(normalizeFrenchText('s’il'));
    expect(normalizeFrenchText('Qu’est-ce')).toBe('quest ce');
  });

  it('expands ligatures', () => {
    expect(normalizeFrenchText('un ŒUF')).toBe('un oeuf');
  });

  it('collapses spaces around French punctuation', () => {
    expect(normalizeFrenchText('  Des pâtes  !  ')).toBe('des pates');
  });
});

describe('splitSentenceIntoWords', () => {
  it('keeps the original word for display and drops punctuation-only tokens', () => {
    expect(splitSentenceIntoWords('Ce soir , je mange !')).toEqual([
      { displayWord: 'Ce', normalizedWord: 'ce' },
      { displayWord: 'soir', normalizedWord: 'soir' },
      { displayWord: 'je', normalizedWord: 'je' },
      { displayWord: 'mange', normalizedWord: 'mange' },
    ]);
  });

  it('splits hyphenated words', () => {
    expect(splitSentenceIntoWords("Qu'est-ce").map((sentenceWord) => sentenceWord.normalizedWord)).toEqual(['quest', 'ce']);
  });

  it('counts words in a transcript', () => {
    expect(countSpokenWords('Des pâtes !')).toBe(2);
    expect(countSpokenWords('')).toBe(0);
  });
});
