import {
  hasWrittenSomething,
  insertCharacterAtSelection,
  insertWordAtSelection,
  MAXIMUM_WRITING_CHARACTERS,
} from '../lesson/writingInput';

const at = (position: number) => ({ start: position, end: position });

describe('accent bar', () => {
  it('inserts the character at the cursor and moves the cursor after it', () => {
    expect(insertCharacterAtSelection('a demain', at(0), 'à')).toEqual({ text: 'àa demain', cursorPosition: 1 });
    expect(insertCharacterAtSelection('caf', at(3), 'é')).toEqual({ text: 'café', cursorPosition: 4 });
  });

  it('replaces a selection', () => {
    expect(insertCharacterAtSelection('cafe', { start: 3, end: 4 }, 'é')).toEqual({ text: 'café', cursorPosition: 4 });
  });

  it('survives a stale cursor beyond the text', () => {
    expect(insertCharacterAtSelection('ca', at(10), 'ç')).toEqual({ text: 'caç', cursorPosition: 3 });
  });
});

describe('help blocks', () => {
  it('adds spaces around a word in the middle of the text', () => {
    expect(insertWordAtSelection('Oui,merci', at(4), 'avec plaisir')).toEqual({ text: 'Oui, avec plaisir merci', cursorPosition: 18 });
  });

  it('adds no space at the start, after a space or before punctuation', () => {
    expect(insertWordAtSelection('', at(0), 'Oui')).toEqual({ text: 'Oui ', cursorPosition: 4 });
    expect(insertWordAtSelection('Oui !', at(3), 'merci')).toEqual({ text: 'Oui merci !', cursorPosition: 9 });
    expect(insertWordAtSelection('Merci ', at(6), 'à demain')).toEqual({ text: 'Merci à demain ', cursorPosition: 15 });
  });

  it('never goes beyond the maximum length', () => {
    const almostFull = 'a'.repeat(MAXIMUM_WRITING_CHARACTERS - 2);
    const result = insertWordAtSelection(almostFull, at(almostFull.length), 'avec plaisir');
    expect(result.text).toHaveLength(MAXIMUM_WRITING_CHARACTERS);
    expect(result.cursorPosition).toBeLessThanOrEqual(MAXIMUM_WRITING_CHARACTERS);
  });
});

it('needs at least one letter before «Prüfen»', () => {
  expect(hasWrittenSomething('   ')).toBe(false);
  expect(hasWrittenSomething('!?')).toBe(false);
  expect(hasWrittenSomething('ça')).toBe(true);
});
