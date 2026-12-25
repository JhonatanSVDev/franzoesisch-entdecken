/**
 * The small French → German dictionary behind a tap on a word: works offline and only knows the
 * words of the lessons (frenchGermanWords.json, one short meaning per word form). Pure logic.
 */
import frenchGermanWords from './frenchGermanWords.json';

export interface DictionaryEntry {
  frenchWord: string;
  /** null: the dictionary does not know this word. */
  german: string | null;
}

export interface FrenchTextPiece {
  text: string;
  /** Words can be tapped; spaces, punctuation and numbers cannot. */
  isWord: boolean;
}

const GERMAN_BY_FRENCH_WORD = new Map(Object.entries(frenchGermanWords as Record<string, string>));

/** Letters, with apostrophes and hyphens only between or after letters («l'eau», «est-ce», «j'»). */
const FRENCH_WORD_PATTERN = /\p{L}+(?:['’-]\p{L}+)*['’]?/gu;

export function normalizeFrenchWord(frenchWord: string): string {
  return frenchWord.normalize('NFC').toLowerCase().replace(/’/g, "'").replace(/^[^\p{L}]+|[^\p{L}']+$/gu, '');
}

export function splitFrenchText(frenchText: string): FrenchTextPiece[] {
  const textPieces: FrenchTextPiece[] = [];
  let pieceStart = 0;
  for (const wordMatch of frenchText.matchAll(FRENCH_WORD_PATTERN)) {
    // «14h30», «2e»: part of a number, not a word to look up.
    const isInsideNumber = /\d/.test(frenchText[wordMatch.index - 1] ?? '');
    if (isInsideNumber) continue;
    if (wordMatch.index > pieceStart) textPieces.push({ text: frenchText.slice(pieceStart, wordMatch.index), isWord: false });
    textPieces.push({ text: wordMatch[0], isWord: true });
    pieceStart = wordMatch.index + wordMatch[0].length;
  }
  if (pieceStart < frenchText.length) textPieces.push({ text: frenchText.slice(pieceStart), isWord: false });
  return textPieces;
}

export function isFrenchWord(possibleWord: string): boolean {
  return splitFrenchText(possibleWord).some((textPiece) => textPiece.isWord);
}

/** «l'eau» → l', eau · «peux-tu» → peux, tu. The apostrophe stays with the short word. */
function splitCompoundWord(normalizedWord: string): string[] {
  return normalizedWord
    .split('-')
    .flatMap((hyphenPart) => hyphenPart.split(/(?<=')/))
    .filter((wordPart) => /\p{L}/u.test(wordPart));
}

/** The whole word if it is known («aujourd'hui», «c'est»), otherwise one entry per part. */
export function lookUpFrenchWord(tappedWord: string): DictionaryEntry[] {
  const normalizedWord = normalizeFrenchWord(tappedWord);
  if (normalizedWord === '') return [];
  const wholeWordMeaning = GERMAN_BY_FRENCH_WORD.get(normalizedWord);
  if (wholeWordMeaning) return [{ frenchWord: normalizedWord, german: wholeWordMeaning }];
  return splitCompoundWord(normalizedWord).map((wordPart) => ({ frenchWord: wordPart, german: GERMAN_BY_FRENCH_WORD.get(wordPart) ?? null }));
}
