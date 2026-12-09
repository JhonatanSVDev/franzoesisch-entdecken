/**
 * The tappable examples of «Was bedeuten die Farben?» (PRD v7 2.5): one short French phrase per sign,
 * built in the same shape the content compiler produces, so they are drawn by MarkedSentenceView.
 * Silent letters are written in square brackets inside a word: "croissan[t]".
 */
import type { DisplayWord, Gender, MarkedSentence, TextSegment } from '@franzoesisch/content-schema';

interface ExampleWordSpec {
  /** One word; silent letters in square brackets, e.g. "êt[es]". */
  markedWord: string;
  hasLiaisonToNext?: boolean;
  gender?: Gender;
  /** Elided article (l'): the app adds "(m.)" / "(f.)". */
  showsGenderLabel?: boolean;
}

export function segmentsOfMarkedWord(markedWord: string): TextSegment[] {
  return markedWord
    .split(/(\[[^\]]+\])/)
    .filter((piece) => piece !== '')
    .map((piece) => (piece.startsWith('[') ? { text: piece.slice(1, -1), isSilent: true } : { text: piece, isSilent: false }));
}

/** All words of one example; a gendered example is one nominal group. */
export function buildLegendExample(wordSpecs: readonly ExampleWordSpec[]): MarkedSentence {
  const words: DisplayWord[] = wordSpecs.map((wordSpec, wordPosition) => ({
    leadingText: '',
    segments: segmentsOfMarkedWord(wordSpec.markedWord),
    trailingText: wordPosition < wordSpecs.length - 1 ? ' ' : '',
    liaisonToNext: wordSpec.hasLiaisonToNext ?? false,
    ...(wordSpec.gender ? { genderGroup: { gender: wordSpec.gender, groupIndex: 0 } } : {}),
    ...(wordSpec.showsGenderLabel ? { showsGenderLabel: true } : {}),
  }));
  const cleanText = words.map((displayWord) => displayWord.segments.map((textSegment) => textSegment.text).join('') + displayWord.trailingText).join('');
  return { cleanText, words };
}

export interface LegendSection {
  sectionKey: 'gender' | 'silentLetters' | 'liaison';
  examples: MarkedSentence[];
}

export const LEGEND_SECTIONS: readonly LegendSection[] = [
  {
    sectionKey: 'gender',
    examples: [
      buildLegendExample([
        { markedWord: 'un', gender: 'm' },
        { markedWord: 'croissan[t]', gender: 'm' },
      ]),
      buildLegendExample([
        { markedWord: 'un[e]', gender: 'f' },
        { markedWord: 'baguett[e]', gender: 'f' },
      ]),
      buildLegendExample([{ markedWord: "l'ail", gender: 'm', showsGenderLabel: true }]),
    ],
  },
  {
    sectionKey: 'silentLetters',
    examples: [
      buildLegendExample([{ markedWord: 'Je' }, { markedWord: 'voudrai[s]' }]),
      buildLegendExample([{ markedWord: 'Il[s]' }, { markedWord: 'parl[ent]' }]),
    ],
  },
  {
    sectionKey: 'liaison',
    examples: [
      buildLegendExample([{ markedWord: 'Vous', hasLiaisonToNext: true }, { markedWord: 'êt[es]' }]),
      buildLegendExample([{ markedWord: 'des', hasLiaisonToNext: true }, { markedWord: 'enfan[ts]' }]),
    ],
  },
];
