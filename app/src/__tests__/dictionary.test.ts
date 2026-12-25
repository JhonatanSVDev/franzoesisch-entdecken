import type { LoadedEpisode } from '../content/contentLibrary';
import { collectExampleSentences, findExampleSentences } from '../dictionary/exampleSentences';
import { isFrenchWord, lookUpFrenchWord, splitFrenchText } from '../dictionary/frenchDictionary';

const wordsOf = (frenchText: string) => splitFrenchText(frenchText).filter((textPiece) => textPiece.isWord).map((textPiece) => textPiece.text);

describe('dictionary: tapping a French word', () => {
  it('finds the meaning whatever the capitals, punctuation or kind of apostrophe', () => {
    expect(lookUpFrenchWord('légumes')).toEqual([{ frenchWord: 'légumes', german: 'Gemüse' }]);
    expect(lookUpFrenchWord('Légumes !')).toEqual(lookUpFrenchWord('légumes'));
    expect(lookUpFrenchWord('Aujourd’hui')).toEqual([{ frenchWord: "aujourd'hui", german: 'heute' }]);
  });

  it('explains joined words part by part when the whole is not in the dictionary', () => {
    expect(lookUpFrenchWord("l'eau").map(({ frenchWord }) => frenchWord)).toEqual(["l'", 'eau']);
    expect(lookUpFrenchWord('Peux-tu').map(({ frenchWord }) => frenchWord)).toEqual(['peux', 'tu']);
    expect(lookUpFrenchWord('rendez-vous')).toEqual([{ frenchWord: 'rendez-vous', german: 'Termin, Verabredung' }]);
  });

  it('says honestly that a word is unknown', () => {
    expect(lookUpFrenchWord('parapente')).toEqual([{ frenchWord: 'parapente', german: null }]);
    expect(lookUpFrenchWord('constructor')).toEqual([{ frenchWord: 'constructor', german: null }]);
    expect(lookUpFrenchWord('12,50 €')).toEqual([]);
  });

  it('splits a text into words without losing a character', () => {
    const frenchText = "ENTRÉES : l'œuf à 14h30 – 3,50 € (est-ce bon ?)";
    expect(splitFrenchText(frenchText).map((textPiece) => textPiece.text).join('')).toBe(frenchText);
    expect(wordsOf(frenchText)).toEqual(['ENTRÉES', "l'œuf", 'à', 'est-ce', 'bon']);
    expect(isFrenchWord('?')).toBe(false);
  });
});

describe('dictionary: example sentences', () => {
  const lesson = {
    dialogue: [
      { spoken: { sentence: { cleanText: 'Ces légumes sont bons.' } }, german: 'Dieses Gemüse ist gut.' },
      { spoken: { sentence: { cleanText: `${'très '.repeat(30)}légumes.` } }, german: 'zu lang' },
    ],
    speaking: [],
    reviewItems: [
      { french: { sentence: { cleanText: 'légumes' } }, german: 'Gemüse' },
      { french: { sentence: { cleanText: "J'achète des légumes." } }, german: 'Ich kaufe Gemüse.' },
      { french: { sentence: { cleanText: 'Je veux des légumes.' } }, german: 'Sag, dass du Gemüse willst.', germanIsInstruction: true },
      { french: { sentence: { cleanText: 'Les légumes, c’est la vie.' } }, german: 'Gemüse ist das Leben.' },
    ],
  };
  const exampleSentences = collectExampleSentences([{ episode: {}, lessons: [lesson] } as unknown as LoadedEpisode]);

  it('takes at most two short translated sentences with the word, not the one on screen', () => {
    expect(findExampleSentences(exampleSentences, 'légumes', 'Ces légumes sont bons.').map(({ german }) => german)).toEqual(['Ich kaufe Gemüse.', 'Gemüse ist das Leben.']);
    expect(findExampleSentences(exampleSentences, 'légumes', '')).toHaveLength(2);
    expect(findExampleSentences(exampleSentences, 'légume', '')).toEqual([]);
  });

  it('finds the word inside an elision', () => {
    expect(findExampleSentences(exampleSentences, 'achète', '').map(({ german }) => german)).toEqual(['Ich kaufe Gemüse.']);
  });
});
