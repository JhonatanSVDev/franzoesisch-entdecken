/** The micro explanations use light markdown: blank line = paragraph, **bold**, *italic* (French examples). */
export interface TextRun {
  text: string;
  isBold: boolean;
  isItalic: boolean;
}

export function parseLightMarkdown(markdownText: string): TextRun[][] {
  return markdownText
    .split(/\n\s*\n/)
    .map((paragraphText) => paragraphText.replace(/\s*\n\s*/g, ' ').trim())
    .filter((paragraphText) => paragraphText !== '')
    .map((paragraphText) => {
      const textRuns: TextRun[] = [];
      const emphasisPattern = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
      let lastIndex = 0;
      for (const emphasisMatch of paragraphText.matchAll(emphasisPattern)) {
        const matchIndex = emphasisMatch.index ?? 0;
        if (matchIndex > lastIndex) textRuns.push({ text: paragraphText.slice(lastIndex, matchIndex), isBold: false, isItalic: false });
        const markedText = emphasisMatch[0];
        const isBold = markedText.startsWith('**');
        textRuns.push({ text: markedText.slice(isBold ? 2 : 1, isBold ? -2 : -1), isBold, isItalic: !isBold });
        lastIndex = matchIndex + markedText.length;
      }
      if (lastIndex < paragraphText.length) textRuns.push({ text: paragraphText.slice(lastIndex), isBold: false, isItalic: false });
      return textRuns;
    });
}
