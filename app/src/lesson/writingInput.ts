/**
 * Schreiben (PRD v6): pure text logic behind the accent bar and the help blocks, so the screen only
 * keeps the text and the cursor.
 */

/** Characters a German keyboard makes hard to type (accent bar above the keyboard). */
export const WRITING_ACCENT_CHARACTERS = ['é', 'è', 'ê', 'à', 'ç', 'ù', '«', '»'] as const;

/** The Worker reads at most this many characters; the input stops there too. */
export const MAXIMUM_WRITING_CHARACTERS = 300;

export interface TextSelection {
  start: number;
  end: number;
}

export interface TextAfterInsertion {
  text: string;
  /** Where the cursor goes: right after the inserted text. */
  cursorPosition: number;
}

function clampSelection(currentText: string, selection: TextSelection): TextSelection {
  const start = Math.max(0, Math.min(selection.start, currentText.length));
  const end = Math.max(start, Math.min(selection.end, currentText.length));
  return { start, end };
}

function limitLength(textAfter: TextAfterInsertion): TextAfterInsertion {
  if (textAfter.text.length <= MAXIMUM_WRITING_CHARACTERS) return textAfter;
  return { text: textAfter.text.slice(0, MAXIMUM_WRITING_CHARACTERS), cursorPosition: Math.min(textAfter.cursorPosition, MAXIMUM_WRITING_CHARACTERS) };
}

/** Accent bar: the character replaces the selection, nothing else changes. */
export function insertCharacterAtSelection(currentText: string, selection: TextSelection, insertedCharacter: string): TextAfterInsertion {
  const { start, end } = clampSelection(currentText, selection);
  return limitLength({ text: `${currentText.slice(0, start)}${insertedCharacter}${currentText.slice(end)}`, cursorPosition: start + insertedCharacter.length });
}

const NEEDS_NO_SPACE_BEFORE = /[\s'’(«-]$/u;
const NEEDS_NO_SPACE_AFTER = /^[\s.,!?;:)»]/u;

/**
 * Help block («avec plaisir»): inserted as a word, with a space before it unless the cursor is at
 * the start or after a space/apostrophe, and a space after it unless punctuation or a space follows.
 */
export function insertWordAtSelection(currentText: string, selection: TextSelection, insertedWord: string): TextAfterInsertion {
  const { start, end } = clampSelection(currentText, selection);
  const textBefore = currentText.slice(0, start);
  const textAfter = currentText.slice(end);
  const trimmedWord = insertedWord.trim();
  const spaceBefore = textBefore === '' || NEEDS_NO_SPACE_BEFORE.test(textBefore) ? '' : ' ';
  const spaceAfter = NEEDS_NO_SPACE_AFTER.test(textAfter) || /[’']$/u.test(trimmedWord) ? '' : ' ';
  const insertedText = `${spaceBefore}${trimmedWord}${spaceAfter}`;
  return limitLength({ text: `${textBefore}${insertedText}${textAfter}`, cursorPosition: start + insertedText.length });
}

/** «Prüfen» needs at least one letter. */
export function hasWrittenSomething(writtenText: string): boolean {
  return /\p{L}/u.test(writtenText);
}

/** Where she writes (Schreiben «form»): only review and formal e-mail have a second field. */
export type WritingFormKind = 'webForm' | 'review' | 'formalEmail';

/**
 * The text sent to the check: a review title or an e-mail subject goes first, labelled as in the form
 * («Titre : …», «Objet : …»), like in the model answers. An empty title adds nothing.
 */
export function composeWrittenText(formKind: WritingFormKind | undefined, headingText: string, bodyText: string): string {
  const trimmedHeading = headingText.trim();
  if (trimmedHeading === '' || (formKind !== 'review' && formKind !== 'formalEmail')) return bodyText;
  return formKind === 'review' ? `Titre : ${trimmedHeading}\n${bodyText}` : `Objet : ${trimmedHeading}\n\n${bodyText}`;
}
