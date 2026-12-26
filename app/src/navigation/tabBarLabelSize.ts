/**
 * Size of the words in the bottom bar. They grow with the learner's text size and with Android's own,
 * but all four must stay on one line on a 320 dp wide phone: a cut «Wiederho…» helps nobody.
 * Pure logic with tests; the result is the size as drawn, with every factor already in it.
 */
const DESIGNED_LABEL_SIZE = 16;
const SMALLEST_LABEL_SIZE = 13;
/** Average width of a bold letter, as a part of its size. Deliberately a little generous. */
const LETTER_WIDTH = 0.6;
/** «Mehr» is narrower than the icon above it: a tab needs at least this many letters of space. */
const MINIMUM_LETTERS_PER_TAB = 5;
/** Space of each tab that does not belong to its word. */
export const TAB_HORIZONTAL_PADDING = 5;

export function tabBarLabelSize(tabLabels: readonly string[], windowWidth: number, textScale: number): number {
  const letterCount = tabLabels.reduce((total, tabLabel) => total + Math.max(MINIMUM_LETTERS_PER_TAB, tabLabel.length), 0);
  const widthForLetters = windowWidth - tabLabels.length * TAB_HORIZONTAL_PADDING * 2;
  const largestFittingSize = widthForLetters / (letterCount * LETTER_WIDTH);
  return Math.max(SMALLEST_LABEL_SIZE, Math.min(DESIGNED_LABEL_SIZE * textScale, largestFittingSize));
}
