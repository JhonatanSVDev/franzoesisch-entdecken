import { describe, expect, it } from 'vitest';
import type { DisplayWord } from '@franzoesisch/content-schema';
import { MarkupError, parseMarkup } from '../src/markup/parseMarkup';

function describeWord(displayWord: DisplayWord): string {
  return displayWord.segments.map((segment) => (segment.isSilent ? `[${segment.text}]` : segment.text)).join('');
}

describe('parseMarkup with real script examples', () => {
  it('vous‿êt[es]: liaison and silent letters', () => {
    const parsed = parseMarkup('vous‿êt[es]');
    expect(parsed.cleanText).toBe('vous êtes');
    expect(parsed.words.map(describeWord)).toEqual(['vous', 'êt[es]']);
    expect(parsed.words[0]?.liaisonToNext).toBe(true);
    expect(parsed.words[1]?.liaisonToNext).toBe(false);
    expect(parsed.words[1]?.segments).toEqual([
      { text: 'êt', isSilent: false },
      { text: 'es', isSilent: true },
    ]);
  });

  it('{m:deu[x] fi[l]s}: masculine group, silent letter inside the word', () => {
    const parsed = parseMarkup('Moi, j\'ai {m:deu[x] fi[l]s}.');
    expect(parsed.cleanText).toBe("Moi, j'ai deux fils.");
    const groupWords = parsed.words.filter((displayWord) => displayWord.genderGroup);
    expect(groupWords.map(describeWord)).toEqual(['deu[x]', 'fi[l]s']);
    expect(groupWords.every((displayWord) => displayWord.genderGroup?.gender === 'm' && displayWord.genderGroup.groupIndex === 0)).toBe(true);
    expect(parsed.words[parsed.words.length - 1]?.trailingText).toBe('.');
  });

  it('cinquant[e]-cinq‿an[s]: hyphenated word followed by a liaison', () => {
    const parsed = parseMarkup("J'ai cinquant[e]-cinq‿an[s].");
    expect(parsed.cleanText).toBe("J'ai cinquante-cinq ans.");
    expect(parsed.words.map(describeWord)).toEqual(["J'ai", 'cinquant[e]-cinq', 'an[s]']);
    expect(parsed.words[1]?.liaisonToNext).toBe(true);
  });

  it('keeps French spacing before ! and ? as trailing text', () => {
    const parsed = parseMarkup('Bonjour ! Vous‿êt[es] {f:la nouvell[e] voisin[e]} ?');
    expect(parsed.cleanText).toBe('Bonjour ! Vous êtes la nouvelle voisine ?');
    expect(parsed.words[0]?.trailingText).toBe(' ! ');
    expect(parsed.words[parsed.words.length - 1]?.trailingText).toBe(' ?');
    expect(parsed.words.filter((displayWord) => displayWord.genderGroup?.gender === 'f')).toHaveLength(3);
  });

  it('liaison into a gender group and ellipsis after a group', () => {
    const parsed = parseMarkup("J'ai mangé dans‿{m:un bouchon}.");
    expect(parsed.cleanText).toBe("J'ai mangé dans un bouchon.");
    expect(parsed.words.find((displayWord) => describeWord(displayWord) === 'dans')?.liaisonToNext).toBe(true);
    const ellipsis = parseMarkup("Parc[e] que j'ador[e] {f:la cuisin[e] français[e]}… e[t] parc[e] que");
    expect(ellipsis.cleanText).toBe("Parce que j'adore la cuisine française… et parce que");
  });

  it('marks an elided article at the start of a group for the "(m.)" label', () => {
    const parsed = parseMarkup("{m:l'étag[e]}");
    expect(parsed.words[0]?.showsGenderLabel).toBe(true);
    expect(parseMarkup('{f:la voisin[e]}').words[0]?.showsGenderLabel).toBeUndefined();
  });

  it('numbers groups in order', () => {
    const parsed = parseMarkup('{f:Un[e] tradition} ou {f:un[e] baguett[e] normal[e]} ?');
    expect(parsed.words.map((displayWord) => displayWord.genderGroup?.groupIndex)).toEqual([0, 0, undefined, 1, 1, 1]);
  });
});

describe('parseMarkup errors', () => {
  function expectMarkupError(markedText: string, expectedColumn: number, messagePart: string) {
    try {
      parseMarkup(markedText);
    } catch (thrownError) {
      expect(thrownError).toBeInstanceOf(MarkupError);
      expect((thrownError as MarkupError).columnInText).toBe(expectedColumn);
      expect((thrownError as MarkupError).message).toContain(messagePart);
      return;
    }
    throw new Error(`expected a MarkupError for "${markedText}"`);
  }

  it('reports an unclosed bracket at its column', () => expectMarkupError('Je vien[s d[e] Munich', 7, 'sin cerrar'));
  it('reports a bracket left open at the end', () => expectMarkupError('vou[s', 3, 'sin cerrar'));
  it('reports a gender group left open', () => expectMarkupError('{f:la voisin[e]', 0, 'sin cerrar'));
  it('reports an unknown gender letter', () => expectMarkupError('{n:le pain}', 0, '{m:'));
  it('reports nested groups', () => expectMarkupError('{m:un {f:la}}', 6, 'anidar'));
  it('reports a stray closing brace', () => expectMarkupError('la voisine}', 10, 'sin "{m:"'));
  it('reports a liaison next to a space', () => expectMarkupError('vous ‿ êtes', 5, '‿'));
  it('reports a Markdown escape copied from the script', () => expectMarkupError('{m:un moi`\\[s\\]}', 9, 'Comilla invertida'));
  it('reports empty brackets', () => expectMarkupError('vou[]', 4, 'vacíos'));
});
