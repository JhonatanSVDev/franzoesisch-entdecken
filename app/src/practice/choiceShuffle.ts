/**
 * PRD v6: the script lists the correct answer first; the app shuffles the options so the learner
 * never learns positions. The correct index follows the option to its new place.
 */
import { shuffleDifferently } from '../miniGames/miniGameLogic';

export interface ShuffledChoice {
  options: string[];
  correctOptionIndex: number;
}

export function shuffleChoice(options: readonly string[], correctOptionIndex: number, randomNumber: () => number = Math.random): ShuffledChoice {
  const shuffledPositions = shuffleDifferently(
    options.map((_option, optionIndex) => optionIndex),
    randomNumber,
  );
  return {
    options: shuffledPositions.map((optionIndex) => options[optionIndex] as string),
    correctOptionIndex: shuffledPositions.indexOf(correctOptionIndex),
  };
}
