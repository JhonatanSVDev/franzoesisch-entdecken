/**
 * «Schnellcheck» (PRD v7 §4.12: never two passive screens in a row): three words from the cards
 * just seen, heard and matched to their German meaning. Built from the lesson content, so no extra
 * authoring is needed. Pure, so it can be tested without a phone.
 */
import type { ComprehensionQuestion, SpokenSentence, VocabularyCard } from '@franzoesisch/content-schema';
import { germanTexts } from '../i18n/de';

export const QUICK_CHECK_WORD_COUNT = 3;
const OPTIONS_PER_QUESTION = 3;

export interface QuickCheckItem {
  question: ComprehensionQuestion;
  term: SpokenSentence;
}

/** Evenly spread over the cards (first, middle, last), so it is not always the first words. */
function spreadIndexes(cardCount: number, wantedCount: number): number[] {
  if (cardCount <= wantedCount) return Array.from({ length: cardCount }, (_, index) => index);
  return Array.from({ length: wantedCount }, (_, position) => Math.round((position * (cardCount - 1)) / (wantedCount - 1)));
}

/** Empty when fewer than two cards have different meanings (no real choice possible). */
export function buildVocabularyQuickCheck(vocabulary: readonly VocabularyCard[]): QuickCheckItem[] {
  const distinctMeanings = new Set(vocabulary.map((vocabularyCard) => vocabularyCard.german.trim()));
  if (distinctMeanings.size < 2) return [];
  return spreadIndexes(vocabulary.length, QUICK_CHECK_WORD_COUNT).flatMap((cardIndex) => {
    const vocabularyCard = vocabulary[cardIndex];
    if (!vocabularyCard) return [];
    const correctMeaning = vocabularyCard.german.trim();
    const distractors: string[] = [];
    // The following cards (wrapping around) give the wrong options: stable and always from this lesson.
    for (let offset = 1; offset < vocabulary.length && distractors.length < OPTIONS_PER_QUESTION - 1; offset++) {
      const otherMeaning = vocabulary[(cardIndex + offset) % vocabulary.length]?.german.trim();
      if (otherMeaning && otherMeaning !== correctMeaning && !distractors.includes(otherMeaning)) distractors.push(otherMeaning);
    }
    return [
      {
        term: vocabularyCard.term,
        question: {
          id: `quickCheck:${vocabularyCard.id}`,
          questionGerman: germanTexts.lesson.quickCheckQuestion(vocabularyCard.term.sentence.cleanText),
          options: [correctMeaning, ...distractors],
          correctOptionIndex: 0,
        },
      },
    ];
  });
}
