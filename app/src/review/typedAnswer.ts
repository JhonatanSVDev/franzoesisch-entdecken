/**
 * «Schreib das Wort» in the review: the learner types the French word for a German meaning.
 * Like the Worker's Schreiben check, accents, capital letters and punctuation never count (typing on
 * a phone). A missing article is a small slip: the word was known, so the card counts "with hint".
 */
import type { ReviewOutcome } from './leitner';

export type TypedAnswerVerdict = 'correct' | 'missingArticle' | 'notYet';

const LEADING_ARTICLE = /^(?:le|la|les|l|un|une|des|du|de la|de l)\s+/u;

/** Lower case, no accents, apostrophes and punctuation as spaces. */
export function comparableTypedText(typedText: string): string {
  return typedText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function withoutArticle(comparableText: string): string {
  return comparableText.replace(LEADING_ARTICLE, '');
}

export function judgeTypedAnswer(typedText: string, acceptedAnswers: readonly string[]): TypedAnswerVerdict {
  const typedComparable = comparableTypedText(typedText);
  if (typedComparable === '') return 'notYet';
  const acceptedComparables = acceptedAnswers.map(comparableTypedText);
  if (acceptedComparables.includes(typedComparable)) return 'correct';
  const typedHasNoArticle = withoutArticle(typedComparable) === typedComparable;
  if (typedHasNoArticle && acceptedComparables.some((acceptedComparable) => withoutArticle(acceptedComparable) === typedComparable)) return 'missingArticle';
  return 'notYet';
}

export function outcomeOfTypedAnswer(verdict: TypedAnswerVerdict): ReviewOutcome {
  if (verdict === 'correct') return 'correct';
  return verdict === 'missingArticle' ? 'withHint' : 'incorrect';
}
