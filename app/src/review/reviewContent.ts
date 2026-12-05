/**
 * Connects the Leitner states (stored ids) with the review items of the active content, and builds
 * the varied review exercises: which types an item supports, and answer options for the choices.
 */
import type { ReviewItem } from '@franzoesisch/content-schema';
import type { ContentLibrary } from '../content/contentLibrary';
import { shuffleDifferently } from '../miniGames/miniGameLogic';
import { normalizeFrenchText } from '../practice/scoring/textNormalization';
import type { ReviewExerciseType } from './leitner';

export interface LocatedReviewItem {
  reviewItem: ReviewItem;
  lessonId: string;
}

export function collectReviewItems(contentLibrary: Pick<ContentLibrary, 'episodes'>): Map<string, LocatedReviewItem> {
  const reviewItemsById = new Map<string, LocatedReviewItem>();
  for (const loadedEpisode of contentLibrary.episodes) {
    for (const lesson of loadedEpisode.lessons) {
      for (const reviewItem of lesson.reviewItems) reviewItemsById.set(reviewItem.id, { reviewItem, lessonId: lesson.id });
    }
  }
  return reviewItemsById;
}

/** The German meaning, or null when the item has none (or only an instruction like "Sag, dass …"). */
export function germanMeaningOf(reviewItem: ReviewItem): string | null {
  return reviewItem.german && !reviewItem.germanIsInstruction ? reviewItem.german : null;
}

export interface ChoicePools {
  /** German meanings of all items (answer options for "choose the meaning"). */
  germanMeanings: readonly string[];
  /** French text of all items, split by kind so options look alike (words with words, sentences with sentences). */
  frenchTextsByKind: Readonly<Record<ReviewItem['kind'], readonly string[]>>;
}

export function buildChoicePools(reviewItems: Iterable<ReviewItem>): ChoicePools {
  const germanMeanings = new Set<string>();
  const frenchTextsByKind: Record<ReviewItem['kind'], Set<string>> = { vocabulary: new Set(), sentence: new Set(), grammar: new Set() };
  for (const reviewItem of reviewItems) {
    const germanMeaning = germanMeaningOf(reviewItem);
    if (germanMeaning) germanMeanings.add(germanMeaning);
    frenchTextsByKind[reviewItem.kind].add(reviewItem.french.sentence.cleanText);
  }
  return {
    germanMeanings: [...germanMeanings],
    frenchTextsByKind: { vocabulary: [...frenchTextsByKind.vocabulary], sentence: [...frenchTextsByKind.sentence], grammar: [...frenchTextsByKind.grammar] },
  };
}

const MINIMUM_WRONG_OPTIONS = 2;
const MAXIMUM_WRONG_OPTIONS = 3;

function comparableText(optionText: string): string {
  return normalizeFrenchText(optionText);
}

function wrongOptionsFrom(pool: readonly string[], correctText: string): string[] {
  const correctComparable = comparableText(correctText);
  const seen = new Set<string>([correctComparable]);
  const wrongOptions: string[] = [];
  for (const candidate of pool) {
    const candidateComparable = comparableText(candidate);
    if (seen.has(candidateComparable)) continue;
    seen.add(candidateComparable);
    wrongOptions.push(candidate);
  }
  return wrongOptions;
}

function frenchPoolFor(reviewItem: ReviewItem, choicePools: ChoicePools): readonly string[] {
  const sameKind = choicePools.frenchTextsByKind[reviewItem.kind];
  const otherKind = choicePools.frenchTextsByKind[reviewItem.kind === 'vocabulary' ? 'sentence' : 'vocabulary'];
  return wrongOptionsFrom(sameKind, reviewItem.french.sentence.cleanText).length >= MINIMUM_WRONG_OPTIONS ? sameKind : [...sameKind, ...otherKind];
}

/** «Schreib das Wort»: only short vocabulary (at most this many words), typing a sentence is too much. */
const MAXIMUM_WORDS_TO_TYPE = 3;

export function isShortEnoughToType(frenchText: string): boolean {
  return frenchText.trim().split(/\s+/u).filter(Boolean).length <= MAXIMUM_WORDS_TO_TYPE;
}

/**
 * Mixed review (PRD v6): every item kind gets several exercise types —
 * listen and choose, complete (grammar gaps), say aloud, write a word (short vocabulary).
 */
export function availableExerciseTypes(reviewItem: ReviewItem, choicePools: ChoicePools): ReviewExerciseType[] {
  const availableTypes: ReviewExerciseType[] = [];
  const frenchText = reviewItem.french.sentence.cleanText;
  const hasEnoughFrenchOptions = wrongOptionsFrom(frenchPoolFor(reviewItem, choicePools), frenchText).length >= MINIMUM_WRONG_OPTIONS;
  const germanMeaning = germanMeaningOf(reviewItem);
  if (germanMeaning && wrongOptionsFrom(choicePools.germanMeanings, germanMeaning).length >= MINIMUM_WRONG_OPTIONS) availableTypes.push('chooseMeaning');
  if (reviewItem.german && hasEnoughFrenchOptions) availableTypes.push('chooseFrench');
  if (hasEnoughFrenchOptions) availableTypes.push('listenAndChoose');
  if (reviewItem.gap) availableTypes.push('completeGap');
  if (reviewItem.kind === 'vocabulary' && germanMeaning && isShortEnoughToType(frenchText)) availableTypes.push('typeWord');
  if (reviewItem.german) availableTypes.push('sayFromGerman');
  availableTypes.push('listenAndRepeat');
  return availableTypes;
}

export interface ChoiceQuestion {
  options: string[];
  correctOptionIndex: number;
}

function buildChoiceQuestion(correctText: string, pool: readonly string[], randomNumber: () => number): ChoiceQuestion {
  const wrongOptions = shuffleDifferently(wrongOptionsFrom(pool, correctText), randomNumber).slice(0, MAXIMUM_WRONG_OPTIONS);
  const options = shuffleDifferently([correctText, ...wrongOptions], randomNumber);
  return { options, correctOptionIndex: options.indexOf(correctText) };
}

/** "Hör zu: was bedeutet das?" — French audio and text, German options. */
export function buildMeaningQuestion(reviewItem: ReviewItem, choicePools: ChoicePools, randomNumber: () => number): ChoiceQuestion {
  const germanMeaning = germanMeaningOf(reviewItem);
  if (!germanMeaning) throw new Error(`${reviewItem.id} has no German meaning`);
  return buildChoiceQuestion(germanMeaning, choicePools.germanMeanings, randomNumber);
}

/** "Hör zu und wähle" — audio only, French options (the text appears after the answer). */
export function buildListeningQuestion(reviewItem: ReviewItem, choicePools: ChoicePools, randomNumber: () => number): ChoiceQuestion {
  return buildChoiceQuestion(reviewItem.french.sentence.cleanText, frenchPoolFor(reviewItem, choicePools), randomNumber);
}

/** "Wie sagt man das auf Französisch?" — German prompt, French options. */
export function buildFrenchQuestion(reviewItem: ReviewItem, choicePools: ChoicePools, randomNumber: () => number): ChoiceQuestion {
  return buildChoiceQuestion(reviewItem.french.sentence.cleanText, frenchPoolFor(reviewItem, choicePools), randomNumber);
}

/** Accepted French answers for the speaking exercises. */
export function acceptedAnswersOf(reviewItem: ReviewItem): string[] {
  return [reviewItem.french.sentence.cleanText, ...reviewItem.alternativeAnswers];
}
