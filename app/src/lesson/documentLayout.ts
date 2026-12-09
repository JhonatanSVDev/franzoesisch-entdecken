/**
 * Lesen documents keep the layout of the script: columns are separated by two or more spaces
 * («09:34   ANNECY   TER»). The app turns them into real columns instead of relying on a
 * monospaced font, so nothing breaks at large text sizes.
 */
import type { DocumentSegment } from '@franzoesisch/content-schema';

const COLUMN_GAP_PATTERN = /\s{2,}/;

/** The cells of one document line; tappable glossary words stay whole inside their cell. */
export function splitIntoColumns(documentLine: readonly DocumentSegment[]): DocumentSegment[][] {
  const columns: DocumentSegment[][] = [[]];
  for (const segment of documentLine) {
    if (segment.glossaryId) {
      columns.at(-1)?.push(segment);
      continue;
    }
    segment.text.split(COLUMN_GAP_PATTERN).forEach((cellText, partIndex) => {
      if (partIndex > 0) columns.push([]);
      if (cellText !== '') columns.at(-1)?.push({ text: cellText });
    });
  }
  return columns
    .map((cellSegments) => trimCell(cellSegments))
    .filter((cellSegments) => cellSegments.length > 0);
}

function trimCell(cellSegments: DocumentSegment[]): DocumentSegment[] {
  const trimmedSegments = cellSegments.map((segment) => ({ ...segment }));
  const firstSegment = trimmedSegments[0];
  if (firstSegment && !firstSegment.glossaryId) firstSegment.text = firstSegment.text.trimStart();
  const lastSegment = trimmedSegments.at(-1);
  if (lastSegment && !lastSegment.glossaryId) lastSegment.text = lastSegment.text.trimEnd();
  return trimmedSegments.filter((segment) => segment.text !== '');
}

export function lineText(documentLine: readonly DocumentSegment[]): string {
  return documentLine.map((segment) => segment.text).join('');
}

/** «ENTRÉES», «PLATS»: a line in capitals without digits is a section heading (menus, programmes). */
export function isSectionHeading(documentLine: readonly DocumentSegment[]): boolean {
  const plainText = lineText(documentLine).trim();
  return plainText.length >= 3 && !/\d/.test(plainText) && plainText === plainText.toLocaleUpperCase('fr-FR') && /\p{Lu}/u.test(plainText);
}

/** Departure board: a delayed or cancelled train is highlighted like on a real board. */
export function isDepartureAlert(statusText: string): boolean {
  return /retard|supprim|annul/i.test(statusText);
}

/** «TOTAL», «Total à payer»: the sum line of a receipt. */
export function isTotalLine(documentLine: readonly DocumentSegment[]): boolean {
  return /^\s*total\b/i.test(lineText(documentLine));
}
