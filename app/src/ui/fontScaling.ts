/** «Klein» and «Sehr klein» never shrink a text below this size; a text designed smaller keeps its size. */
export const MINIMUM_SHRUNK_FONT_SIZE = 12;

/** Pure: the extra style for the learner's text size, or null when nothing needs to change. */
export function scaledFontStyle(
  flatStyle: { fontSize?: number; lineHeight?: number } | null | undefined,
  fontScale: number,
): { fontSize?: number; lineHeight?: number } | null {
  if (fontScale === 1 || !flatStyle || flatStyle.fontSize === undefined) return null;
  const smallestAllowedFontSize = Math.min(flatStyle.fontSize, MINIMUM_SHRUNK_FONT_SIZE);
  const scaledFontSize = Math.max(flatStyle.fontSize * fontScale, smallestAllowedFontSize);
  const appliedFontScale = scaledFontSize === flatStyle.fontSize * fontScale ? fontScale : scaledFontSize / flatStyle.fontSize;
  return {
    fontSize: scaledFontSize,
    ...(flatStyle.lineHeight !== undefined ? { lineHeight: flatStyle.lineHeight * appliedFontScale } : {}),
  };
}
