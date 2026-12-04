/** WCAG 2.x contrast ratio between two #RRGGBB colours (1 … 21). */
function relativeLuminance(hexColor: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hexColor.slice(offset, offset + 2), 16) / 255);
  const [red, green, blue] = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(firstColor: string, secondColor: string): number {
  const firstLuminance = relativeLuminance(firstColor);
  const secondLuminance = relativeLuminance(secondColor);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

/** WCAG AA: 4.5:1 for normal text, 3:1 for large text and for the outline of controls and icons. */
export const MINIMUM_TEXT_CONTRAST = 4.5;
export const MINIMUM_CONTROL_CONTRAST = 3;
