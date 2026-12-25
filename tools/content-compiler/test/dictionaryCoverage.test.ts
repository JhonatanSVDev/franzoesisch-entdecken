/** Every French word she can tap in a published lesson has a meaning in the app's dictionary. */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lookUpFrenchWord, splitFrenchText } from '../../../app/src/dictionary/frenchDictionary';
import { compileContent } from '../src/index';

/** Collects the French texts whose words can be tapped, wherever they are in a lesson. */
function collectFrenchTexts(contentNode: unknown, frenchTexts: string[]): void {
  if (!contentNode || typeof contentNode !== 'object') return;
  const { cleanText, documentLines, modelAnswers } = contentNode as { cleanText?: unknown; documentLines?: { text: string }[][]; modelAnswers?: string[] };
  if (typeof cleanText === 'string') frenchTexts.push(cleanText);
  if (Array.isArray(documentLines)) frenchTexts.push(...documentLines.map((documentLine) => documentLine.map((segment) => segment.text).join('')));
  if (Array.isArray(modelAnswers)) frenchTexts.push(...modelAnswers);
  for (const childNode of Object.values(contentNode)) collectFrenchTexts(childNode, frenchTexts);
}

/** Compiles all the lessons: more than the usual 5 s on a busy computer. */
const COMPILE_ALL_TIMEOUT_MILLISECONDS = 60_000;

describe('dictionary coverage', () => {
  it('knows every word of the lessons (add missing ones to app/src/dictionary/frenchGermanWords.json)', () => {
    const { episodes } = compileContent(join(import.meta.dirname, '../../../content'));
    const frenchTexts: string[] = [];
    for (const { lessons } of episodes) collectFrenchTexts(lessons, frenchTexts);
    const unknownWords = new Set<string>();
    for (const textPiece of frenchTexts.flatMap(splitFrenchText)) {
      if (!textPiece.isWord) continue;
      for (const { frenchWord, german } of lookUpFrenchWord(textPiece.text)) {
        // Single letters come from spelling («W, E, B») and units.
        if (german === null && frenchWord.length > 1) unknownWords.add(frenchWord);
      }
    }
    expect(frenchTexts.length).toBeGreaterThan(1000);
    expect([...unknownWords].sort()).toEqual([]);
  }, COMPILE_ALL_TIMEOUT_MILLISECONDS);
});
