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

/**
 * How wide each table column should be (flex weights). Equal columns break long words in the
 * middle on a phone («Observatio-ns», «réf-rigérateur»), so every column gets room for its
 * longest word plus a share of its average text length; long free text gets the most space.
 */
export function tableColumnWeights(headerCells: readonly (readonly DocumentSegment[])[], rows: readonly (readonly (readonly DocumentSegment[])[])[]): number[] {
  const allRows = [headerCells, ...rows];
  return headerCells.map((_, columnIndex) => {
    const cellTexts = allRows.map((rowCells) => lineText(rowCells[columnIndex] ?? []).trim());
    const longestWordLength = Math.max(1, ...cellTexts.flatMap((cellText) => cellText.split(/\s+/).map((word) => word.length)));
    const averageTextLength = cellTexts.reduce((lengthSum, cellText) => lengthSum + cellText.length, 0) / cellTexts.length;
    return longestWordLength + averageTextLength / 3;
  });
}

/** A sentence cut in the middle: the line stops after a comma or inside a word group. */
const OPEN_SENTENCE_END_PATTERN = /[,;\p{Ll}]$/u;
/** List items, ticks and numbered steps always keep their own line. */
const LIST_START_PATTERN = /^(\s*[-•✓]\s|\s*\d+[.)]\s)/u;
/** «Chère Maman,» «Bonjour Madame Weber,»: the greeting of a card or letter stays on its own line. */
const GREETING_PATTERN = /^(cher|chère|chers|chères|bonjour|bonsoir|salut|coucou|madame|monsieur)\b.*,$/iu;
/** «Bises,» «Gros bisous,» «Bonne soirée,»: a short closing formula, followed by the signature. */
const CLOSING_FORMULA_PATTERN = /^(\S+\s){0,2}\S+,$/u;

/**
 * Documents made of running text (PRD v7.1 demo fixes): their lines are joined into paragraphs and
 * only the blank lines of the script separate paragraphs. A postcard is a «handwrittenCard».
 */
export const RUNNING_TEXT_DOCUMENT_TYPES: ReadonlySet<string> = new Set(['newspaperClipping', 'infoPanel', 'handwrittenCard', 'notice']);

/** A line that has its own place in the layout and is never joined with its neighbours. */
function isStructuralLine(documentLine: readonly DocumentSegment[]): boolean {
  const plainText = lineText(documentLine).trim();
  return (
    splitIntoColumns(documentLine).length > 1 ||
    isSectionHeading(documentLine) ||
    LIST_START_PATTERN.test(plainText) ||
    splitLabeledLine(documentLine) !== null ||
    isPlaceAndDateLine(documentLine) ||
    GREETING_PATTERN.test(plainText)
  );
}

function canJoinLines(previousLine: readonly DocumentSegment[], nextLine: readonly DocumentSegment[], joinWholeParagraphs: boolean): boolean {
  if (previousLine.length === 0 || nextLine.length === 0) return false;
  if (splitIntoColumns(previousLine).length > 1 || splitIntoColumns(nextLine).length > 1) return false;
  if (isSectionHeading(previousLine) || isSectionHeading(nextLine)) return false;
  const previousText = lineText(previousLine).trimEnd();
  const nextText = lineText(nextLine).trimStart();
  if (LIST_START_PATTERN.test(nextText)) return false;
  if (joinWholeParagraphs) {
    return !isStructuralLine(previousLine) && !isStructuralLine(nextLine) && !CLOSING_FORMULA_PATTERN.test(nextText.trimEnd()) && !CLOSING_FORMULA_PATTERN.test(previousText);
  }
  return OPEN_SENTENCE_END_PATTERN.test(previousText) && /^\p{Ll}/u.test(nextText);
}

/**
 * The scripts wrap long sentences by hand («… devant les stations Perrache,» / «Bellecour …»); on a
 * phone those breaks leave ragged half-empty lines.
 * - Running text (`joinWholeParagraphs`: newspaper, info panel, card or postcard, notice): every
 *   paragraph becomes one flowing block; only blank lines separate paragraphs. The first block (title
 *   and subtitle, masthead, place and date, greeting), headlines, list items, columns,
 *   «Label : text» lines, greetings, short closing formulas and the signature after them keep their
 *   own line.
 * - Other documents: only a line that obviously continues the sentence (it starts in lower case
 *   after a line ending in a comma or a lower-case word) is joined to the previous one.
 */
export function joinWrappedLines(documentLines: readonly (readonly DocumentSegment[])[], { joinWholeParagraphs }: { joinWholeParagraphs: boolean }): DocumentSegment[][] {
  const firstBlankLineIndex = documentLines.findIndex((documentLine) => lineText(documentLine).trim() === '');
  const joinedLines: DocumentSegment[][] = [];
  documentLines.forEach((documentLine, lineIndex) => {
    const previousLine = joinedLines.at(-1);
    const isInFirstBlock = joinWholeParagraphs && (firstBlankLineIndex === -1 ? lineIndex <= 1 : lineIndex <= firstBlankLineIndex);
    if (previousLine && !isInFirstBlock && canJoinLines(previousLine, documentLine, joinWholeParagraphs)) {
      joinedLines[joinedLines.length - 1] = [...previousLine, { text: ' ' }, ...documentLine];
    } else {
      joinedLines.push([...documentLine]);
    }
  });
  return joinedLines;
}

/** Room a table column needs at the drawn text size (dp); below that a table is shown as cards. */
export const MINIMUM_TABLE_COLUMN_WIDTH = 170;

/**
 * «État des lieux» on a narrow screen: three columns side by side leave no room for the words, so
 * every row becomes a card (room as title, then «État : …», «Observations : …»). The width counts
 * in the text size she chose in the app and in Android.
 */
export function showsTableRowsAsCards(windowWidth: number, drawnFontScale: number, columnCount: number): boolean {
  return windowWidth / Math.max(drawnFontScale, 0.1) < columnCount * MINIMUM_TABLE_COLUMN_WIDTH;
}
