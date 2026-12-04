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
