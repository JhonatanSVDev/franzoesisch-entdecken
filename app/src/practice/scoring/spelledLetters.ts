/**
 * Spelling (Katrins Satz «Double V, E, B, E, R.», PRD v7.1): recognisers write spoken French letters
 * in many ways — "W E B E R", "double v e b e r", "double vé, eu, bé, eu, air", or the whole word
 * "Weber". Reference and transcript both become a sequence of letters before they are compared, so
 * only the letters count.
 */
import { normalizeFrenchText } from './textNormalization';

/** Spoken French letter names and the homophones recognisers produce, normalised (no accents, no apostrophes). */
const SPOKEN_NAMES_BY_LETTER: Readonly<Record<string, readonly string[]>> = {
  a: ['ah', 'ha'],
  b: ['be', 'bes'],
  c: ['ce', 'ces', 'ses', 'sait', 'cest', 'sest'],
  d: ['de', 'des'],
  e: ['eu', 'euh', 'eux', 'oeufs'],
  f: ['ef', 'effe'],
  g: ['ge', 'geai', 'jai'],
  h: ['ache', 'hache'],
  i: ['ie'],
  j: ['ji', 'gi', 'jy'],
  k: ['ka', 'ca', 'cas'],
  l: ['el', 'elle', 'elles', 'aile', 'ailes'],
  m: ['em', 'emme', 'aime'],
  n: ['enne', 'haine'],
  o: ['oh', 'eau', 'eaux', 'au', 'aux'],
  p: ['pe', 'pet', 'paix'],
  q: ['cu', 'qu'],
  r: ['er', 'erre', 'air', 'aire', 'ere', 'hair', 'erres', 'airs'],
  s: ['es', 'esse'],
  t: ['te', 'the', 'tes'],
  u: ['hu', 'hue'],
  v: ['ve', 'vais'],
  w: ['doublev', 'doubleve'],
  x: ['ix', 'ixe'],
  y: ['igrec', 'igrek'],
  z: ['zed', 'zede'],
};

const LETTER_BY_SPOKEN_NAME: ReadonlyMap<string, string> = new Map(
  Object.entries(SPOKEN_NAMES_BY_LETTER).flatMap(([letter, spokenNames]) => spokenNames.map((spokenName) => [spokenName, letter] as const)),
);

/** Words that join the next one into a letter name: «double v» = W, «i grec» = Y. */
const TWO_WORD_LETTERS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  double: { v: 'w', ve: 'w', vais: 'w' },
  i: { grec: 'y', grecque: 'y' },
};

function letterOfToken(normalizedToken: string): string | null {
  if (/^[a-z]$/.test(normalizedToken)) return normalizedToken;
  return LETTER_BY_SPOKEN_NAME.get(normalizedToken) ?? null;
}

interface LetterReading {
  letters: string[];
  /** Tokens that are no letter name (a whole word such as "Weber", or anything else). */
  unknownTokens: string[];
}

function readLetters(text: string, splitUnknownWords: boolean): LetterReading {
  const tokens = normalizeFrenchText(text).split(' ').filter(Boolean);
  const letters: string[] = [];
  const unknownTokens: string[] = [];
  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
    const token = tokens[tokenIndex] as string;
    const nextToken = tokens[tokenIndex + 1];
    const twoWordLetter = nextToken ? TWO_WORD_LETTERS[token]?.[nextToken] : undefined;
    if (twoWordLetter) {
      letters.push(twoWordLetter);
      tokenIndex++;
      continue;
    }
    const letter = letterOfToken(token);
    if (letter) {
      letters.push(letter);
      continue;
    }
    unknownTokens.push(token);
    // The recogniser sometimes joins the spelled letters into the word itself ("Weber").
    if (splitUnknownWords && /^[a-z]+$/.test(token)) letters.push(...token);
  }
  return { letters, unknownTokens };
}

/**
 * The letters of a spelling sentence («Double V, E, B, E, R.» → w e b e r), or null when the
 * sentence is not a spelling (any word that is no letter name, or fewer than two letters).
 */
export function spelledLettersOf(referenceSentence: string): string[] | null {
  const { letters, unknownTokens } = readLetters(referenceSentence, false);
  return unknownTokens.length === 0 && letters.length >= 2 ? letters : null;
}

/** Letters the learner said, from any recogniser transcript ("double v e b e r", "W. E. B. E. R.", "Weber"). */
export function lettersInTranscript(transcript: string): string[] {
  return readLetters(transcript, true).letters;
}

/** Letters as shown in the feedback: «W E B E R». */
export function toSpelledLetterText(letters: readonly string[]): string {
  return letters.map((letter) => letter.toUpperCase()).join(' ');
}
