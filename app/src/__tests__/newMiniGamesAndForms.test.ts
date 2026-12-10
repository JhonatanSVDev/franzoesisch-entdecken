import { celebrationStars, restingStarTop, showsRestingStars } from '../episode/celebration';
import { deviceFallbackTextFor } from '../audio/deviceFallbackText';
import { lessonSourcesById } from '../library/learnerLibrary';
import { isDepartureAlert, isSectionHeading, isTotalLine, splitIntoColumns } from '../lesson/documentLayout';
import { composeWrittenText } from '../lesson/writingInput';
import { isSequenceInOrder, isTypedAnswerCorrect } from '../miniGames/miniGameLogic';

describe('Reihenfolge (episode 3 onwards)', () => {
  it('needs every sentence in the order of the script', () => {
    expect(isSequenceInOrder([0, 1, 2, 3], 4)).toBe(true);
    expect(isSequenceInOrder([0, 2, 1, 3], 4)).toBe(false);
    expect(isSequenceInOrder([0, 1, 2], 4)).toBe(false);
  });
});

describe('«Hör und tipp!»', () => {
  it('compares a spelled word without case, accents or spaces', () => {
    expect(isTypedAnswerCorrect('weber', 'Weber', 'spelling')).toBe(true);
    expect(isTypedAnswerCorrect(' W E B E R ', 'Weber', 'spelling')).toBe(true);
    expect(isTypedAnswerCorrect('Geneve', 'Genève', 'spelling')).toBe(true);
    expect(isTypedAnswerCorrect('Webber', 'Weber', 'spelling')).toBe(false);
    expect(isTypedAnswerCorrect('', 'Weber', 'spelling')).toBe(false);
  });

  it('compares a phone number by its digits only', () => {
    expect(isTypedAnswerCorrect('0478123456', '04 78 12 34 56', 'phoneNumber')).toBe(true);
    expect(isTypedAnswerCorrect('04.78.12.34.56', '04 78 12 34 56', 'phoneNumber')).toBe(true);
    expect(isTypedAnswerCorrect('04 78 12 34 65', '04 78 12 34 56', 'phoneNumber')).toBe(false);
    expect(isTypedAnswerCorrect('--', '04 78 12 34 56', 'phoneNumber')).toBe(false);
  });

  it('lets the device voice spell letter by letter when the audio is missing', () => {
    const sentence = { cleanText: 'Weber', words: [] };
    expect(deviceFallbackTextFor({ sentence, spellOut: true })).toBe('W, E, B, E, R');
    expect(deviceFallbackTextFor({ sentence: { cleanText: 'Genève', words: [] }, spellOut: true })).toBe('G, E, N, È, V, E');
    expect(deviceFallbackTextFor({ sentence })).toBe('Weber');
  });
});

describe('Schreiben forms', () => {
  it('puts the review title or the e-mail subject in front of the text', () => {
    expect(composeWrittenText('review', 'Un vrai bouchon !', 'Très bon repas.')).toBe('Titre : Un vrai bouchon !\nTrès bon repas.');
    expect(composeWrittenText('formalEmail', ' Prolongation ', 'Monsieur, …')).toBe('Objet : Prolongation\n\nMonsieur, …');
    expect(composeWrittenText('formalEmail', '   ', 'Monsieur, …')).toBe('Monsieur, …');
    expect(composeWrittenText('webForm', 'ignored', 'Bonjour')).toBe('Bonjour');
    expect(composeWrittenText(undefined, 'ignored', 'Salut')).toBe('Salut');
  });
});

describe('«Mein Wortschatz» / «Meine Grammatik»: source episode', () => {
  it('knows episode and lesson number of every lesson', () => {
    const sources = lessonSourcesById([
      { episode: { order: 3 }, lessons: [{ id: 'ep03-l1', order: 1 }, { id: 'ep03-l2', order: 2 }] },
      { episode: { order: 6 }, lessons: [{ id: 'ep06-l4', order: 4 }] },
    ]);
    expect(sources.get('ep03-l2')).toEqual({ episodeOrder: 3, lessonOrder: 2 });
    expect(sources.get('ep06-l4')).toEqual({ episodeOrder: 6, lessonOrder: 4 });
    expect(sources.get('ep01-l1')).toBeUndefined();
  });
});

describe('Lesen documents in columns (episodes 3–6)', () => {
  it('splits a line at two or more spaces and keeps tappable words whole', () => {
    expect(splitIntoColumns([{ text: '09:52   GRENOBLE             TER   Voie —   supprimé' }]).map((cell) => cell.map((segment) => segment.text).join(''))).toEqual([
      '09:52',
      'GRENOBLE',
      'TER',
      'Voie —',
      'supprimé',
    ]);
    expect(splitIntoColumns([{ text: '2 × ' }, { text: 'Verre de vin blanc', glossaryId: 'gl' }, { text: '      12,00 €' }])).toEqual([
      [{ text: '2 × ' }, { text: 'Verre de vin blanc', glossaryId: 'gl' }],
      [{ text: '12,00 €' }],
    ]);
    expect(splitIntoColumns([{ text: 'Une seule colonne, avec des espaces simples.' }])).toHaveLength(1);
  });

  it('recognises menu sections, alerts on the board and the receipt total', () => {
    expect(isSectionHeading([{ text: 'ENTRÉES' }])).toBe(true);
    expect(isSectionHeading([{ text: 'Salade lyonnaise' }])).toBe(false);
    expect(isSectionHeading([{ text: 'TOTAL   81,00 €' }])).toBe(false);
    expect(isDepartureAlert('retard 10 min')).toBe(true);
    expect(isDepartureAlert('supprimé')).toBe(true);
    expect(isDepartureAlert("à l'heure")).toBe(false);
    expect(isTotalLine([{ text: 'TOTAL                       81,00 €' }])).toBe(true);
    expect(isTotalLine([{ text: '2 × Café   5,00 €' }])).toBe(false);
  });
});

describe('season finale celebration', () => {
  it('places every star inside the area, starting within the first 0.7 s', () => {
    const stars = celebrationStars();
    expect(stars).toHaveLength(14);
    for (const star of stars) {
      expect(star.leftPercent).toBeGreaterThanOrEqual(0);
      expect(star.leftPercent).toBeLessThanOrEqual(92);
      expect(star.delayMilliseconds).toBeLessThan(700);
      expect(star.sizePoints).toBeGreaterThanOrEqual(18);
    }
    expect(celebrationStars()).toEqual(stars);
  });

  it('keeps the stars after the rise instead of leaving an empty area', () => {
    expect(showsRestingStars(false, false)).toBe(false); // rising
    expect(showsRestingStars(false, true)).toBe(true); // risen: they rest
    expect(showsRestingStars(true, false)).toBe(true); // «Animationen entfernen»: still from the start
    for (let starIndex = 0; starIndex < 14; starIndex += 1) {
      expect(restingStarTop(starIndex)).toBeGreaterThanOrEqual(20);
      expect(restingStarTop(starIndex) + 31).toBeLessThanOrEqual(130); // largest star inside the area
    }
  });
});
