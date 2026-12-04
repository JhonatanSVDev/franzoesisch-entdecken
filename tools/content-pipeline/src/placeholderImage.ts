/**
 * Placeholder illustration per lesson: a calm watercolour-like card with the lesson title and the
 * scene description, until the final illustration exists in content/illustrations/<id>.png|webp|jpg.
 */
import { Resvg } from '@resvg/resvg-js';

const IMAGE_WIDTH = 1200;
const IMAGE_HEIGHT = 800;
const DESCRIPTION_CHARACTERS_PER_LINE = 58;
const BACKGROUND_COLORS = ['#F3E6D3', '#E4ECDD', '#E3E9F1', '#F2E1DC'];

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function wrapText(text: string, charactersPerLine: number): string[] {
  const wrappedLines: string[] = [];
  let currentLine = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (currentLine && `${currentLine} ${word}`.length > charactersPerLine) {
      wrappedLines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = currentLine ? `${currentLine} ${word}` : word;
    }
  }
  if (currentLine) wrappedLines.push(currentLine);
  return wrappedLines;
}

/** subtitleText is German (the lesson goal): the scene description is a brief for the illustrator, in Spanish, and never shown in the app. */
export function buildPlaceholderSvg(titleText: string, subtitleText: string, colorIndex: number): string {
  const backgroundColor = BACKGROUND_COLORS[colorIndex % BACKGROUND_COLORS.length];
  const descriptionLines = wrapText(subtitleText, DESCRIPTION_CHARACTERS_PER_LINE).slice(0, 8);
  const descriptionElements = descriptionLines
    .map((descriptionLine, lineIndex) => `<text x="80" y="${330 + lineIndex * 46}" font-size="32" fill="#4A4038">${escapeXml(descriptionLine)}</text>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${IMAGE_HEIGHT}" viewBox="0 0 ${IMAGE_WIDTH} ${IMAGE_HEIGHT}">` +
    `<rect width="100%" height="100%" fill="${backgroundColor}"/>` +
    `<circle cx="1020" cy="150" r="190" fill="#FFFFFF" opacity="0.35"/>` +
    `<circle cx="160" cy="700" r="260" fill="#FFFFFF" opacity="0.25"/>` +
    `<text x="80" y="150" font-size="30" fill="#8A7A6A" font-style="italic">Platzhalter – Illustration folgt</text>` +
    `<text x="80" y="230" font-size="60" font-weight="bold" fill="#3A322C">${escapeXml(titleText)}</text>` +
    descriptionElements +
    `</svg>`
  );
}

export function renderSvgToPng(svgText: string): Uint8Array {
  const renderer = new Resvg(svgText, {
    font: { loadSystemFonts: true, defaultFontFamily: process.platform === 'win32' ? 'Segoe UI' : 'DejaVu Sans' },
    fitTo: { mode: 'original' },
  });
  return new Uint8Array(renderer.render().asPng());
}
