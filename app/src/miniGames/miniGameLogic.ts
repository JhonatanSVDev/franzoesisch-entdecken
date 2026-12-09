/**
 * Mini games (PRD 4.6): no timers, no lives, no penalties. A wrong answer only says
 * "noch nicht ganz" and lets the learner try again; the solution can always be shown.
 */
import { normalizeFrenchText } from '../practice/scoring/textNormalization';

/** Fisher–Yates; for more than one element the result differs from the original order when possible. */
export function shuffleDifferently<Item>(originalItems: readonly Item[], randomNumberGenerator: () => number = Math.random): Item[] {
  const shuffledItems = [...originalItems];
  for (let attempt = 0; attempt < 5; attempt++) {
    for (let itemIndex = shuffledItems.length - 1; itemIndex > 0; itemIndex--) {
      const swapIndex = Math.floor(randomNumberGenerator() * (itemIndex + 1));
      [shuffledItems[itemIndex], shuffledItems[swapIndex]] = [shuffledItems[swapIndex]!, shuffledItems[itemIndex]!];
    }
    if (shuffledItems.some((shuffledItem, itemIndex) => shuffledItem !== originalItems[itemIndex])) break;
  }
  return shuffledItems;
}

/** Satz bauen: the chosen blocks form the solution (punctuation, accents and spacing ignored). */
export function isSentenceBuiltCorrectly(chosenBlocks: readonly string[], solutionText: string): boolean {
  return normalizeFrenchText(chosenBlocks.join(' ')).replace(/ /g, '') === normalizeFrenchText(solutionText).replace(/ /g, '');
}

/** Zuordnen: tracks which left items are matched; a wrong pair is simply not accepted. */
export interface MatchingState {
  matchedLeftItems: ReadonlySet<string>;
  selectedLeftItem: string | null;
}

export const EMPTY_MATCHING_STATE: MatchingState = { matchedLeftItems: new Set(), selectedLeftItem: null };

export type MatchingAttempt = 'matched' | 'wrongPair' | 'noLeftSelected';

export function tryMatchPair(
  matchingState: MatchingState,
  chosenRightItem: string,
  pairs: readonly { left: string; right: string }[],
): { nextState: MatchingState; attempt: MatchingAttempt } {
  const selectedLeftItem = matchingState.selectedLeftItem;
  if (!selectedLeftItem) return { nextState: matchingState, attempt: 'noLeftSelected' };
  const isCorrectPair = pairs.some((pair) => pair.left === selectedLeftItem && pair.right === chosenRightItem);
  if (!isCorrectPair) return { nextState: { ...matchingState, selectedLeftItem: null }, attempt: 'wrongPair' };
  return {
    nextState: { matchedLeftItems: new Set([...matchingState.matchedLeftItems, selectedLeftItem]), selectedLeftItem: null },
    attempt: 'matched',
  };
}

export function isMatchingComplete(matchingState: MatchingState, pairCount: number): boolean {
  return matchingState.matchedLeftItems.size === pairCount;
}

/** Reihenfolge: the sentences were tapped in the order of the script (indexes 0, 1, 2 …). */
export function isSequenceInOrder(chosenSentenceIndexes: readonly number[], sentenceCount: number): boolean {
  return chosenSentenceIndexes.length === sentenceCount && chosenSentenceIndexes.every((sentenceIndex, position) => sentenceIndex === position);
}

export type TypedAnswerKind = 'spelling' | 'phoneNumber';

/**
 * «Hör und tipp!»: a spelled word counts without case, accents or spaces («geneve» = «Genève»); a
 * phone number counts by its digits only («04.78.12.34.56» = «04 78 12 34 56»).
 */
export function isTypedAnswerCorrect(typedText: string, expectedAnswer: string, answerKind: TypedAnswerKind): boolean {
  if (answerKind === 'phoneNumber') {
    const typedDigits = typedText.replace(/\D/g, '');
    return typedDigits !== '' && typedDigits === expectedAnswer.replace(/\D/g, '');
  }
  const typedLetters = normalizeFrenchText(typedText).replace(/ /g, '');
  return typedLetters !== '' && typedLetters === normalizeFrenchText(expectedAnswer).replace(/ /g, '');
}
