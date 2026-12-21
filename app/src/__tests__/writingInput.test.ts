import {
  hasWrittenSomething,
  insertCharacterAtSelection,
  insertWordAtSelection,
  MAXIMUM_FORMAL_EMAIL_CHARACTERS,
  MAXIMUM_WRITING_CHARACTERS,
  maximumWritingCharactersFor,
} from '../lesson/writingInput';
import { buildWritingAssessmentRequest } from '../lesson/writingCheck';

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

  it('puts «. » before a block with a capital letter when the text before ends with a word (Ep. 12 speech)', () => {
    const speechSoFar = 'Chers voisins, chers amis, Quand je suis arrivée, je ne connaissais personne ';
    expect(insertWordAtSelection(speechSoFar, at(speechSoFar.length), 'Je suis tellement contente que vous soyez là')).toEqual({
      text: 'Chers voisins, chers amis, Quand je suis arrivée, je ne connaissais personne. Je suis tellement contente que vous soyez là ',
      cursorPosition: 123,
    });
    expect(insertWordAtSelection('Merci', at(5), 'Bonne soirée')).toEqual({ text: 'Merci. Bonne soirée ', cursorPosition: 20 });
  });

  it('adds no full stop after . ! ? : … , ; or before a block in lower case', () => {
    expect(insertWordAtSelection('Merci pour tout ! ', at(18), 'Je reviendrai')).toEqual({ text: 'Merci pour tout ! Je reviendrai ', cursorPosition: 32 });
    expect(insertWordAtSelection('Quelques conseils :', at(19), 'Fermez la porte')).toEqual({ text: 'Quelques conseils : Fermez la porte ', cursorPosition: 36 });
    expect(insertWordAtSelection('Chers voisins, chers amis,', at(26), 'Quand je suis arrivée,')).toEqual({ text: 'Chers voisins, chers amis, Quand je suis arrivée, ', cursorPosition: 50 });
    expect(insertWordAtSelection('Quand je suis arrivée,', at(22), 'je ne connaissais personne')).toEqual({ text: 'Quand je suis arrivée, je ne connaissais personne ', cursorPosition: 50 });
    expect(insertWordAtSelection('', at(0), 'Chers voisins,')).toEqual({ text: 'Chers voisins, ', cursorPosition: 15 });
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

describe('formal e-mail (Ep. 6 L4)', () => {
  const FORMAL_EMAIL_MODEL_ANSWER =
    "Monsieur,\n\nJe vous écris pour vous demander si je peux rester un mois de plus. Serait-il possible de prolonger ma location jusqu'au 31 janvier ?\n\nJe vous remercie par avance.\n\nCordialement,\nKatrin Weber";
  /** A learner who writes more than the model answer (a reason, a polite extra sentence). */
  const LONGER_FORMAL_EMAIL = FORMAL_EMAIL_MODEL_ANSWER.replace(
    'Je vous remercie',
    "Je me plais beaucoup à Lyon et mon cours de français continue en janvier. Bien sûr, je paie le loyer de janvier comme d'habitude. Je vous remercie",
  );

  it('leaves room for a whole formal e-mail; other texts keep 300 characters', () => {
    expect(LONGER_FORMAL_EMAIL.length).toBeGreaterThan(MAXIMUM_WRITING_CHARACTERS);
    expect(maximumWritingCharactersFor('formalEmail')).toBe(MAXIMUM_FORMAL_EMAIL_CHARACTERS);
    expect(MAXIMUM_FORMAL_EMAIL_CHARACTERS).toBeGreaterThanOrEqual(LONGER_FORMAL_EMAIL.length);
    expect(maximumWritingCharactersFor(undefined)).toBe(MAXIMUM_WRITING_CHARACTERS);
    expect(maximumWritingCharactersFor('review')).toBe(MAXIMUM_WRITING_CHARACTERS);
    expect(maximumWritingCharactersFor('webForm')).toBe(MAXIMUM_WRITING_CHARACTERS);
    // Season 2: cards, diary pages, group messages and the speech have 3–5 sentences.
    for (const longTextFormKind of ['card', 'diary', 'groupChat', 'speech'] as const) expect(maximumWritingCharactersFor(longTextFormKind)).toBe(MAXIMUM_FORMAL_EMAIL_CHARACTERS);
    const nearlyFullEmail = 'a'.repeat(MAXIMUM_FORMAL_EMAIL_CHARACTERS - 1);
    expect(insertWordAtSelection(nearlyFullEmail, at(nearlyFullEmail.length), 'Cordialement,', MAXIMUM_FORMAL_EMAIL_CHARACTERS).text).toHaveLength(MAXIMUM_FORMAL_EMAIL_CHARACTERS);
    expect(insertCharacterAtSelection('a'.repeat(400), at(400), 'é', MAXIMUM_FORMAL_EMAIL_CHARACTERS).text).toHaveLength(401);
  });

  it('sends the writing criteria of the lesson to /assess-writing, and nothing when the lesson has none', () => {
    const schreiben = {
      id: 'ep06-l4/mail',
      titleGerman: 'E-Mail',
      taskGerman: 'Schreib Monsieur Garnier.',
      modelAnswers: [FORMAL_EMAIL_MODEL_ANSWER],
      helpBlocks: [],
      writingCriteria: 'Formal register: «vous», «Monsieur», «Cordialement»; no «Salut», no «Bisous».',
    };
    expect(buildWritingAssessmentRequest(schreiben, 'Monsieur, …', 'challenging')).toEqual({
      taskGerman: 'Schreib Monsieur Garnier.',
      modelAnswers: [FORMAL_EMAIL_MODEL_ANSWER],
      learnerText: 'Monsieur, …',
      writingCriteria: schreiben.writingCriteria,
      difficultyMode: 'challenging',
    });
    const { writingCriteria: _unusedCriteria, ...withoutCriteria } = schreiben;
    expect(buildWritingAssessmentRequest(withoutCriteria, 'Salut', null)).not.toHaveProperty('writingCriteria');
  });
});
