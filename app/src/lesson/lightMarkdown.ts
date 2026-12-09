/**
 * The micro explanations, tips and «Gut zu wissen» use light markdown: blank line = paragraph,
 * **bold**, *italic* (French examples, also nested: *ich **bin** gegangen*), list lines («- », «1. »)
 * and small tables («| a | b |»).
 */
export interface TextRun {
  text: string;
  isBold: boolean;
  isItalic: boolean;
}

export type MarkdownBlock =
  | { kind: 'paragraph'; textRuns: TextRun[] }
  /** marker is «•» for «- » lines and «1.» etc. for numbered lines. */
  | { kind: 'listItem'; marker: string; textRuns: TextRun[] }
  /** A table row; the row above a «| --- |» line is the header. */
  | { kind: 'tableRow'; cells: TextRun[][]; isHeader: boolean };

/** «**» switches bold, «*» switches italic; neighbouring text with the same style becomes one run. */
export function parseEmphasis(lineText: string): TextRun[] {
  const textRuns: TextRun[] = [];
  let isBold = false;
  let isItalic = false;
  let pendingText = '';
  const flushPendingText = () => {
    if (pendingText === '') return;
    const previousRun = textRuns.at(-1);
    if (previousRun && previousRun.isBold === isBold && previousRun.isItalic === isItalic) previousRun.text += pendingText;
    else textRuns.push({ text: pendingText, isBold, isItalic });
    pendingText = '';
  };
  for (let characterIndex = 0; characterIndex < lineText.length; characterIndex++) {
    if (lineText.startsWith('**', characterIndex)) {
      flushPendingText();
      isBold = !isBold;
      characterIndex++;
    } else if (lineText[characterIndex] === '*') {
      flushPendingText();
      isItalic = !isItalic;
    } else {
      pendingText += lineText[characterIndex];
    }
  }
  flushPendingText();
  return textRuns;
}

const LIST_LINE_PATTERN = /^(?:[-•]|(\d+)\.)\s+(.*)$/;
const TABLE_SEPARATOR_PATTERN = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

function tableCellsOf(lineText: string): string[] {
  return lineText
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cellText) => cellText.trim());
}

export function parseMarkdownBlocks(markdownText: string): MarkdownBlock[] {
  const markdownBlocks: MarkdownBlock[] = [];
  for (const paragraphText of markdownText.split(/\n\s*\n/)) {
    const lines = paragraphText.split('\n').map((lineText) => lineText.trim());
    let paragraphLines: string[] = [];
    const flushParagraph = () => {
      const joinedText = paragraphLines.join(' ').trim();
      if (joinedText !== '') markdownBlocks.push({ kind: 'paragraph', textRuns: parseEmphasis(joinedText) });
      paragraphLines = [];
    };
    lines.forEach((lineText, lineIndex) => {
      if (lineText.startsWith('|')) {
        flushParagraph();
        if (TABLE_SEPARATOR_PATTERN.test(lineText)) return;
        const isHeader = TABLE_SEPARATOR_PATTERN.test(lines[lineIndex + 1] ?? '');
        markdownBlocks.push({ kind: 'tableRow', cells: tableCellsOf(lineText).map(parseEmphasis), isHeader });
        return;
      }
      const listMatch = LIST_LINE_PATTERN.exec(lineText);
      if (listMatch) {
        flushParagraph();
        markdownBlocks.push({ kind: 'listItem', marker: listMatch[1] ? `${listMatch[1]}.` : '•', textRuns: parseEmphasis(listMatch[2] ?? '') });
        return;
      }
      paragraphLines.push(lineText);
    });
    flushParagraph();
  }
  return markdownBlocks;
}
