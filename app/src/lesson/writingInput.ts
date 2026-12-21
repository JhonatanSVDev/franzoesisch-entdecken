/**
 * Schreiben (PRD v6): pure text logic behind the accent bar and the help blocks, so the screen only
 * keeps the text and the cursor.
 */

/** Characters a German keyboard makes hard to type (accent bar above the keyboard). */
export const WRITING_ACCENT_CHARACTERS = ['é', 'è', 'ê', 'à', 'ç', 'ù', '«', '»'] as const;

/** The Worker gives the model at most 300 characters; for short texts the input stops there too. */
export const MAXIMUM_WRITING_CHARACTERS = 300;
/**
 * A formal e-mail needs room for greeting, request and closing (the model answer of Ep. 6 L4 has
 * about 330 characters). The Worker keeps its beginning and its end (200 + 100 characters), so the
 * greeting and the closing always reach the model.
 */
export const MAXIMUM_FORMAL_EMAIL_CHARACTERS = 500;

/** Where she writes (Schreiben «form»): only review and formal e-mail have a second field. */
export type WritingFormKind = 'webForm' | 'review' | 'formalEmail' | 'groupChat' | 'card' | 'diary' | 'speech';

/**
 * Texts of 3–5 sentences need more room than a message: a formal e-mail, and in season 2 a card or
 * postcard, a diary page, a message to a group chat and a speech (their model answers have 230–400
 * characters). The Worker still keeps the beginning and the end of a long text (200 + 100 characters).
 */
const LONG_TEXT_FORM_KINDS: ReadonlySet<WritingFormKind> = new Set(['formalEmail', 'card', 'diary', 'groupChat', 'speech']);

export function maximumWritingCharactersFor(formKind: WritingFormKind | undefined): number {
  return formKind && LONG_TEXT_FORM_KINDS.has(formKind) ? MAXIMUM_FORMAL_EMAIL_CHARACTERS : MAXIMUM_WRITING_CHARACTERS;
}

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

function limitLength(textAfter: TextAfterInsertion, maximumCharacters: number): TextAfterInsertion {
  if (textAfter.text.length <= maximumCharacters) return textAfter;
  return { text: textAfter.text.slice(0, maximumCharacters), cursorPosition: Math.min(textAfter.cursorPosition, maximumCharacters) };
}

/** Accent bar: the character replaces the selection, nothing else changes. */
export function insertCharacterAtSelection(
  currentText: string,
  selection: TextSelection,
  insertedCharacter: string,
  maximumCharacters: number = MAXIMUM_WRITING_CHARACTERS,
): TextAfterInsertion {
  const { start, end } = clampSelection(currentText, selection);
  return limitLength(
    { text: `${currentText.slice(0, start)}${insertedCharacter}${currentText.slice(end)}`, cursorPosition: start + insertedCharacter.length },
    maximumCharacters,
  );
}

const NEEDS_NO_SPACE_BEFORE = /[\s'’(«-]$/u;
const NEEDS_NO_SPACE_AFTER = /^[\s.,!?;:)»]/u;

/** The text before ends with a word (letter or number), so a new sentence needs a full stop first. */
const ENDS_WITH_WORD = /[\p{L}\p{N}]\s*$/u;

/**
 * Help block («avec plaisir»): inserted as a word, with a space before it unless the cursor is at
 * the start or after a space/apostrophe, and a space after it unless punctuation or a space follows.
 * A block that starts a sentence («Je suis tellement contente …») after a text that ends with a word
 * gets «. » before it, so the blocks do not run into each other. After «.», «!», «?», «:», «…», a
 * comma or a semicolon nothing is added.
 */
export function insertWordAtSelection(
  currentText: string,
  selection: TextSelection,
  insertedWord: string,
  maximumCharacters: number = MAXIMUM_WRITING_CHARACTERS,
): TextAfterInsertion {
  const { start, end } = clampSelection(currentText, selection);
  const trimmedWord = insertedWord.trim();
  const startsNewSentence = /^\p{Lu}/u.test(trimmedWord) && ENDS_WITH_WORD.test(currentText.slice(0, start));
  const textBefore = startsNewSentence ? `${currentText.slice(0, start).trimEnd()}.` : currentText.slice(0, start);
  const textAfter = currentText.slice(end);
  const spaceBefore = textBefore === '' || NEEDS_NO_SPACE_BEFORE.test(textBefore) ? '' : ' ';
  const spaceAfter = NEEDS_NO_SPACE_AFTER.test(textAfter) || /[’']$/u.test(trimmedWord) ? '' : ' ';
  const insertedText = `${spaceBefore}${trimmedWord}${spaceAfter}`;
  return limitLength({ text: `${textBefore}${insertedText}${textAfter}`, cursorPosition: textBefore.length + insertedText.length }, maximumCharacters);
}

/** «Prüfen» needs at least one letter. */
export function hasWrittenSomething(writtenText: string): boolean {
  return /\p{L}/u.test(writtenText);
}

/**
 * The text sent to the check: a review title or an e-mail subject goes first, labelled as in the form
 * («Titre : …», «Objet : …»), like in the model answers. An empty title adds nothing.
 */
export function composeWrittenText(formKind: WritingFormKind | undefined, headingText: string, bodyText: string): string {
  const trimmedHeading = headingText.trim();
  if (trimmedHeading === '' || (formKind !== 'review' && formKind !== 'formalEmail')) return bodyText;
  return formKind === 'review' ? `Titre : ${trimmedHeading}\n${bodyText}` : `Objet : ${trimmedHeading}\n\n${bodyText}`;
}
