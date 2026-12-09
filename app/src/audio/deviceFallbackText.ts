import type { SpokenSentence } from '@franzoesisch/content-schema';

/**
 * What the device voice reads when the prepared audio is missing (e.g. a draft episode without
 * audio). A spelled word is read letter by letter: «Weber» → «W, E, B, E, R».
 */
export function deviceFallbackTextFor(spokenSentence: Pick<SpokenSentence, 'sentence' | 'spellOut'>): string {
  const cleanText = spokenSentence.sentence.cleanText;
  if (!spokenSentence.spellOut) return cleanText;
  return [...cleanText.replace(/[^\p{L}]/gu, '')].map((letter) => letter.toUpperCase()).join(', ');
}
