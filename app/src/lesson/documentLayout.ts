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

/** «Matin : brouillard…» / «[Vent] : faible.»: a short label, then its value. */
export interface LabeledLine {
  labelSegments: DocumentSegment[];
  valueSegments: DocumentSegment[];
}

const LABEL_SEPARATOR_PATTERN = /\s?:\s/;
const MAXIMUM_LABEL_CHARACTERS = 32;

/**
 * Season 2 documents (weather forecast, recipe, info panel, invitation, report) write «Label : text».
 * The label is shown in bold. Not a label: a long sentence part, a sentence with an end mark, or a
 * bracket («Merci de lui ouvrir la porte (code : 4721B)»).
 */
export function splitLabeledLine(documentLine: readonly DocumentSegment[]): LabeledLine | null {
  const labelSegments: DocumentSegment[] = [];
  for (const [segmentIndex, segment] of documentLine.entries()) {
    if (segment.glossaryId) {
      labelSegments.push(segment);
      continue;
    }
    const separatorMatch = LABEL_SEPARATOR_PATTERN.exec(segment.text);
    if (!separatorMatch) {
      labelSegments.push(segment);
      continue;
    }
    const labelEnd = segment.text.slice(0, separatorMatch.index);
    const fullLabelSegments = labelEnd === '' ? labelSegments : [...labelSegments, { text: labelEnd }];
    const labelText = lineText(fullLabelSegments).trim();
    if (labelText === '' || labelText.length > MAXIMUM_LABEL_CHARACTERS || /[.!?()«»]/.test(labelText)) return null;
    const valueStart = segment.text.slice(separatorMatch.index + separatorMatch[0].length);
    const valueSegments = [...(valueStart === '' ? [] : [{ text: valueStart }]), ...documentLine.slice(segmentIndex + 1)];
    if (valueSegments.length === 0) return null;
    return { labelSegments: trimLabel(fullLabelSegments), valueSegments };
  }
  return null;
}

function trimLabel(labelSegments: DocumentSegment[]): DocumentSegment[] {
  const firstSegment = labelSegments[0];
  return firstSegment && !firstSegment.glossaryId ? [{ ...firstSegment, text: firstSegment.text.trimStart() }, ...labelSegments.slice(1)] : labelSegments;
}

/** «Attention : verglas possible»: a warning in a weather forecast, highlighted (colour AND an icon). */
export function isWarningLabel(labelSegments: readonly DocumentSegment[]): boolean {
  return /^(attention|alerte|vigilance)\b/i.test(lineText(labelSegments).trim());
}

/** «Astuce : préparez-la la veille»: the tip of a recipe. */
export function isTipLabel(labelSegments: readonly DocumentSegment[]): boolean {
  return /^(astuce|conseil)\b/i.test(lineText(labelSegments).trim());
}

/** «3. Pendant ce temps, …»: a numbered recipe step; the number becomes a badge. */
export function splitNumberedStep(documentLine: readonly DocumentSegment[]): { stepNumber: number; stepSegments: DocumentSegment[] } | null {
  const firstSegment = documentLine[0];
  if (!firstSegment || firstSegment.glossaryId) return null;
  const numberMatch = /^\s*(\d{1,2})\.\s+/.exec(firstSegment.text);
  if (!numberMatch) return null;
  const restOfFirstSegment = firstSegment.text.slice(numberMatch[0].length);
  return {
    stepNumber: Number(numberMatch[1]),
    stepSegments: [...(restOfFirstSegment === '' ? [] : [{ text: restOfFirstSegment }]), ...documentLine.slice(1)],
  };
}

/** «✓ Numéro de suivi inclus»: an included service of a price list (the tick becomes an icon). */
export function splitCheckmarkLine(documentLine: readonly DocumentSegment[]): DocumentSegment[] | null {
  const firstSegment = documentLine[0];
  if (!firstSegment || firstSegment.glossaryId || !/^\s*✓\s*/.test(firstSegment.text)) return null;
  const restOfFirstSegment = firstSegment.text.replace(/^\s*✓\s*/, '');
  return [...(restOfFirstSegment === '' ? [] : [{ text: restOfFirstSegment }]), ...documentLine.slice(1)];
}

/** One block of a document with columns (price list, «état des lieux»). */
export type ColumnBlock =
  | { kind: 'line'; segments: DocumentSegment[] }
  /** Two cells side by side («Locataire : …   Propriétaire : …»). */
  | { kind: 'pair'; cells: DocumentSegment[][] }
  /** Three or more columns on consecutive lines: the first line is the header. */
  | { kind: 'table'; headerCells: DocumentSegment[][]; rows: DocumentSegment[][][] };

/**
 * Groups the lines of a price list or a report: consecutive lines with the same number of columns
 * (three or more) become one table whose first line is the header; two columns stay a pair.
 */
export function groupColumnBlocks(documentLines: readonly (readonly DocumentSegment[])[]): ColumnBlock[] {
  const columnBlocks: ColumnBlock[] = [];
  for (const documentLine of documentLines) {
    const cells = splitIntoColumns(documentLine);
    const previousBlock = columnBlocks.at(-1);
    if (cells.length >= 3) {
      if (previousBlock?.kind === 'table' && previousBlock.headerCells.length === cells.length) previousBlock.rows.push(cells);
      else columnBlocks.push({ kind: 'table', headerCells: cells, rows: [] });
    } else if (cells.length === 2) {
      columnBlocks.push({ kind: 'pair', cells });
    } else {
      columnBlocks.push({ kind: 'line', segments: [...documentLine] });
    }
  }
  return columnBlocks;
}

/** «Saint-Jean-de-Luz, le 18 juillet 1978»: the place and date of a card, written top right. */
export function isPlaceAndDateLine(documentLine: readonly DocumentSegment[]): boolean {
  return /,\s*le\s+\d{1,2}(er)?\s+\p{L}+\s+\d{4}\s*$/u.test(lineText(documentLine).trim());
}

/** The signature of a card or letter: its last line that is not empty («Ta Claire»). */
export function signatureLineIndex(documentLines: readonly (readonly DocumentSegment[])[]): number {
  for (let lineIndex = documentLines.length - 1; lineIndex >= 0; lineIndex -= 1) {
    if (lineText(documentLines[lineIndex] ?? []).trim() !== '') return lineIndex;
  }
  return -1;
}
