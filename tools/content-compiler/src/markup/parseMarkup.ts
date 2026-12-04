/**
 * Parses the script markup into display tokens:
 *   [es]        silent letters inside a word      vou[s], êt[es]
 *   ‿           liaison between two words         vous‿êt[es], cinq‿an[s]
 *   {m:…} {f:…} masculine / feminine nominal group {f:la voisin[e]}
 * Speaker prefixes ("@claire:") are handled by the caller, not here.
 * Errors carry the 0-based column inside the marked text so the caller can report file:line:column.
 */
import type { DisplayWord, Gender, MarkedSentence, TextSegment } from '@franzoesisch/content-schema';

export class MarkupError extends Error {
  constructor(
    message: string,
    readonly columnInText: number,
  ) {
    super(message);
  }
}

const LIAISON_MARK = '‿';
const WORD_CHARACTER_PATTERN = /[\p{L}\p{N}'’-]/u;
const ELIDED_ARTICLE_PATTERN = /^[lL]['’]/;

function isWordCharacter(character: string): boolean {
  return WORD_CHARACTER_PATTERN.test(character);
}

interface WordUnderConstruction {
  leadingText: string;
  segments: TextSegment[];
  genderGroup?: { gender: Gender; groupIndex: number };
}

function appendToSegments(segments: TextSegment[], character: string, isSilent: boolean): void {
  const lastSegment = segments[segments.length - 1];
  if (lastSegment && lastSegment.isSilent === isSilent) lastSegment.text += character;
  else segments.push({ text: character, isSilent });
}

export function parseMarkup(markedText: string): MarkedSentence {
  const finishedWords: DisplayWord[] = [];
  let currentWord: WordUnderConstruction | null = null;
  let pendingLeadingText = '';
  let silentBracketStartColumn: number | null = null;
  let openGenderGroup: { gender: Gender; groupIndex: number; startColumn: number; wordCountAtStart: number } | null = null;
  let nextGenderGroupIndex = 0;
  let wordEndedByLiaison = false;

  const finishCurrentWord = (endedByLiaison: boolean) => {
    if (!currentWord) return;
    const finishedWord: DisplayWord = {
      leadingText: currentWord.leadingText,
      segments: currentWord.segments,
      trailingText: endedByLiaison ? ' ' : '',
      liaisonToNext: endedByLiaison,
    };
    if (currentWord.genderGroup) finishedWord.genderGroup = currentWord.genderGroup;
    finishedWords.push(finishedWord);
    currentWord = null;
  };

  const appendBetweenWords = (character: string) => {
    const previousWord = finishedWords[finishedWords.length - 1];
    if (previousWord && !wordEndedByLiaison) previousWord.trailingText += character;
    else pendingLeadingText += character;
  };

  for (let column = 0; column < markedText.length; column += 1) {
    const character = markedText[column] as string;

    if (silentBracketStartColumn !== null) {
      if (character === ']') {
        if (column === silentBracketStartColumn + 1) throw new MarkupError('Corchetes vacíos "[]": dentro va la letra muda, p. ej. vou[s].', column);
        silentBracketStartColumn = null;
        continue;
      }
      if (!isWordCharacter(character)) {
        throw new MarkupError(`"[" sin cerrar: dentro de "[…]" solo puede haber letras y aparece "${character}" en la columna ${column + 1}.`, silentBracketStartColumn);
      }
      appendToSegments((currentWord as WordUnderConstruction).segments, character, true);
      continue;
    }

    if (character === '[') {
      if (!currentWord) {
        currentWord = { leadingText: pendingLeadingText, segments: [] };
        if (openGenderGroup) currentWord.genderGroup = { gender: openGenderGroup.gender, groupIndex: openGenderGroup.groupIndex };
        pendingLeadingText = '';
        wordEndedByLiaison = false;
      }
      silentBracketStartColumn = column;
      continue;
    }
    if (character === ']') throw new MarkupError('"]" sin "[" de apertura.', column);

    if (character === '{') {
      if (openGenderGroup) throw new MarkupError('Los grupos de género no se pueden anidar: falta cerrar el "{" anterior.', column);
      if (currentWord) throw new MarkupError('"{" debe ir al principio de una palabra (deja un espacio antes).', column);
      const genderLetter = markedText[column + 1];
      if ((genderLetter !== 'm' && genderLetter !== 'f') || markedText[column + 2] !== ':') {
        throw new MarkupError('Un grupo de género empieza con "{m:" o "{f:".', column);
      }
      openGenderGroup = { gender: genderLetter, groupIndex: nextGenderGroupIndex, startColumn: column, wordCountAtStart: finishedWords.length };
      nextGenderGroupIndex += 1;
      column += 2;
      continue;
    }
    if (character === '}') {
      if (!openGenderGroup) throw new MarkupError('"}" sin "{m:" o "{f:" de apertura.', column);
      finishCurrentWord(false);
      if (finishedWords.length === openGenderGroup.wordCountAtStart) throw new MarkupError('Grupo de género vacío.', openGenderGroup.startColumn);
      const firstWordOfGroup = finishedWords[openGenderGroup.wordCountAtStart] as DisplayWord;
      const firstWordText = firstWordOfGroup.segments.map((segment) => segment.text).join('');
      if (ELIDED_ARTICLE_PATTERN.test(firstWordText)) firstWordOfGroup.showsGenderLabel = true;
      openGenderGroup = null;
      continue;
    }

    if (character === LIAISON_MARK) {
      const previousCharacter = markedText[column - 1];
      const nextCharacter = markedText[column + 1];
      const followsWord = currentWord !== null || previousCharacter === '}';
      const precedesWord = nextCharacter !== undefined && (isWordCharacter(nextCharacter) || nextCharacter === '{');
      if (!followsWord || !precedesWord) throw new MarkupError('"‿" debe unir dos palabras sin espacios: vous‿êt[es].', column);
      if (currentWord) finishCurrentWord(true);
      else {
        const previousWord = finishedWords[finishedWords.length - 1] as DisplayWord;
        previousWord.liaisonToNext = true;
        previousWord.trailingText = ' ';
      }
      wordEndedByLiaison = true;
      continue;
    }

    if (character === '@') throw new MarkupError('"@personaje:" solo puede ir al principio de una línea de diálogo.', column);
    if (character === '\\') throw new MarkupError('Barra invertida "\\" no permitida (¿un escape de Markdown copiado del guion?).', column);
    if (character === '`') throw new MarkupError('Comilla invertida "`" no permitida (¿copiada del Markdown del guion?).', column);

    if (isWordCharacter(character)) {
      if (!currentWord) {
        currentWord = { leadingText: pendingLeadingText, segments: [] };
        if (openGenderGroup) currentWord.genderGroup = { gender: openGenderGroup.gender, groupIndex: openGenderGroup.groupIndex };
        pendingLeadingText = '';
        wordEndedByLiaison = false;
      }
      appendToSegments(currentWord.segments, character, false);
      continue;
    }

    // whitespace or punctuation ends the current word
    finishCurrentWord(false);
    wordEndedByLiaison = false;
    appendBetweenWords(character === ' ' ? ' ' : character);
  }

  if (silentBracketStartColumn !== null) throw new MarkupError('"[" sin cerrar.', silentBracketStartColumn);
  if (openGenderGroup) throw new MarkupError(`"{${openGenderGroup.gender}:" sin cerrar con "}".`, openGenderGroup.startColumn);
  finishCurrentWord(false);
  if (finishedWords.length === 0) throw new MarkupError('El texto no contiene ninguna palabra.', 0);
  if (pendingLeadingText.trim() !== '') {
    (finishedWords[finishedWords.length - 1] as DisplayWord).trailingText += pendingLeadingText;
  }

  const lastWord = finishedWords[finishedWords.length - 1] as DisplayWord;
  lastWord.trailingText = lastWord.trailingText.replace(/\s+$/, '');
  return { cleanText: buildCleanText(finishedWords), words: finishedWords };
}

/** Text without markup: silent letters stay (they are written, just not spoken), liaison marks become spaces. */
export function buildCleanText(displayWords: readonly DisplayWord[]): string {
  return displayWords
    .map((displayWord) => displayWord.leadingText + displayWord.segments.map((segment) => segment.text).join('') + displayWord.trailingText)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripMarkup(markedText: string): string {
  return parseMarkup(markedText).cleanText;
}
