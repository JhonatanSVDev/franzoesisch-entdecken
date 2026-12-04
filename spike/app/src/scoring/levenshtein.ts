/** Classic edit distance (insertions, deletions, substitutions), two rows of memory. */
export function computeLevenshteinDistance(firstText: string, secondText: string): number {
  if (firstText === secondText) return 0;
  if (firstText.length === 0) return secondText.length;
  if (secondText.length === 0) return firstText.length;

  let previousRow = Array.from({ length: secondText.length + 1 }, (_, columnIndex) => columnIndex);
  for (let rowIndex = 1; rowIndex <= firstText.length; rowIndex++) {
    const currentRow = [rowIndex];
    for (let columnIndex = 1; columnIndex <= secondText.length; columnIndex++) {
      const substitutionCost = firstText[rowIndex - 1] === secondText[columnIndex - 1] ? 0 : 1;
      currentRow[columnIndex] = Math.min(
        (previousRow[columnIndex] ?? 0) + 1,
        (currentRow[columnIndex - 1] ?? 0) + 1,
        (previousRow[columnIndex - 1] ?? 0) + substitutionCost,
      );
    }
    previousRow = currentRow;
  }
  return previousRow[secondText.length] ?? 0;
}

/** Two normalized words count as the same if they differ by at most maximumDistance edits. */
export function areWordsCloseEnough(firstNormalizedWord: string, secondNormalizedWord: string, maximumDistance: number): boolean {
  if (firstNormalizedWord === secondNormalizedWord) return true;
  if (maximumDistance <= 0) return false;
  if (Math.abs(firstNormalizedWord.length - secondNormalizedWord.length) > maximumDistance) return false;
  return computeLevenshteinDistance(firstNormalizedWord, secondNormalizedWord) <= maximumDistance;
}
