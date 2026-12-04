/** Every apostrophe variant a recogniser or keyboard may produce. */
const APOSTROPHE_PATTERN = /['’ʼ`´]/g;

/**
 * Normalises French text for comparison: lower case, no accents, ligatures expanded,
 * apostrophes removed (so "s'il" and "s’il" both become "sil"), punctuation turned into spaces.
 */
export function normalizeFrenchText(originalText: string): string {
  return originalText
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(APOSTROPHE_PATTERN, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface SentenceWord {
  /** As written in the sentence, e.g. "plaît." */
  displayWord: string;
  /** Normalised for comparison, e.g. "plait" */
  normalizedWord: string;
}

/**
 * Splits a sentence into words for display and comparison. Hyphenated words such as
 * "qu'est-ce" become several comparison words but stay one display word per part.
 */
export function splitSentenceIntoWords(sentenceText: string): SentenceWord[] {
  const sentenceWords: SentenceWord[] = [];
  for (const whitespaceSeparatedToken of sentenceText.split(/\s+/)) {
    for (const hyphenSeparatedPart of whitespaceSeparatedToken.split('-')) {
      const normalizedWord = normalizeFrenchText(hyphenSeparatedPart).replace(/ /g, '');
      if (normalizedWord !== '') sentenceWords.push({ displayWord: hyphenSeparatedPart, normalizedWord });
    }
  }
  return sentenceWords;
}

export function countSpokenWords(transcript: string): number {
  return splitSentenceIntoWords(transcript).length;
}
