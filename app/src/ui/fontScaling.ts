/** Pure: the extra style for the learner's text size, or null when nothing needs to change. */
export function scaledFontStyle(
  flatStyle: { fontSize?: number; lineHeight?: number } | null | undefined,
  fontScale: number,
): { fontSize?: number; lineHeight?: number } | null {
  if (fontScale === 1 || !flatStyle || flatStyle.fontSize === undefined) return null;
  return {
    fontSize: flatStyle.fontSize * fontScale,
    ...(flatStyle.lineHeight !== undefined ? { lineHeight: flatStyle.lineHeight * fontScale } : {}),
  };
}
