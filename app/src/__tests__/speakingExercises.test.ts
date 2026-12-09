import { buildSharedDebugEntryText } from '../debug/sharedDebugEntry';
import { germanTexts } from '../i18n/de';
import { DEFAULT_APP_CONFIG } from '../practice/appConfig';
import { buildNoteForOpenKatrinsSatz, evaluateAgainstAcceptedAnswers, findMissingRequiredWords } from '../practice/katrinsSatzEvaluation';
import { judgeOfflineOpenAnswer, pickEncouragementTemplate } from '../practice/openAnswerEvaluation';
import { EMPTY_EXERCISE_PRACTICE_STATE, recordPracticeAttempt } from '../practice/practiceState';
import { toReferenceCalibration } from '../practice/referenceScores';
import { buildFunctionWordSet } from '../practice/scoring/functionWords';
import { isWordExemptByCalibration } from '../practice/scoring/referenceCalibration';
import { lettersInTranscript, spelledLettersOf, toSpelledLetterText } from '../practice/scoring/spelledLetters';

const functionWordSet = buildFunctionWordSet(DEFAULT_APP_CONFIG.functionWords);
const ACCEPTED_ANSWERS = ["Je viens d'Allemagne.", 'Je suis allemande.', "Je viens de Munich, en Allemagne."];

describe('Katrins Satz', () => {
  it('picks the closest accepted answer', () => {
    const closest = evaluateAgainstAcceptedAnswers('je suis allemande', ACCEPTED_ANSWERS, functionWordSet, 1);
    expect(closest.acceptedAnswer).toBe('Je suis allemande.');
    expect(closest.guidedResult.resultType).toBe('perfekt');
  });

  it('gives "fast" when one content word is missing', () => {
    const closest = evaluateAgainstAcceptedAnswers('je viens de Munich', ACCEPTED_ANSWERS, functionWordSet, 1);
    expect(closest.guidedResult.resultType).toBe('fast');
    expect(closest.guidedResult.wordToImprove).toMatch(/Allemagne/);
  });

  it('finds required words, also elided', () => {
    expect(findMissingRequiredWords("Je suis à Lyon parce que j'aime la ville", ['parce que'])).toEqual([]);
    expect(findMissingRequiredWords("Je suis là parce qu'il fait beau", ['parce que'])).toEqual([]);
    expect(findMissingRequiredWords('Je suis à Lyon pour le travail', ['parce que'])).toEqual(['parce que']);
    expect(findMissingRequiredWords("J'ai acheté une baguette", ["j'ai acheté"])).toEqual([]);
  });

  it('tells the language model the task and the required words', () => {
    expect(buildNoteForOpenKatrinsSatz('Sag, warum du in Lyon bist.', ['parce que'])).toContain('"parce que"');
  });

  it('gives the language model every variant of the script as an example, after the required words', () => {
    const noteForModel = buildNoteForOpenKatrinsSatz('Erzähl Claire zwei Dinge.', ["j'ai"], ["J'ai fait le tour du lac.", "J'ai pris le bateau."]);
    expect(noteForModel).toContain(`"J'ai fait le tour du lac." | "J'ai pris le bateau."`);
    expect(noteForModel.indexOf('must use')).toBeLessThan(noteForModel.indexOf('Examples'));
  });
});

describe('spelling (Katrins Satz «Double V, E, B, E, R.», evaluation "reference")', () => {
  const WEBER = ['Double V, E, B, E, R.'];

  it('reads a spelling reference as letters and refuses ordinary sentences', () => {
    expect(spelledLettersOf('Double V, E, B, E, R.')).toEqual(['w', 'e', 'b', 'e', 'r']);
    expect(spelledLettersOf('I grec, Z.')).toEqual(['y', 'z']);
    expect(spelledLettersOf('Je suis allemande.')).toBeNull();
    expect(spelledLettersOf('A.')).toBeNull();
    expect(toSpelledLetterText(['w', 'e'])).toBe('W E');
  });

  it('understands the ways a recogniser writes spoken letters', () => {
    for (const transcript of ['double v e b e r', 'W. E. B. E. R.', 'Double vé, eu, bé, eu, erre.', 'doublevé e b e air', 'Weber', 'W E B E R']) {
      expect(lettersInTranscript(transcript)).toEqual(['w', 'e', 'b', 'e', 'r']);
    }
  });

  it('Perfekt for the right letters, Fast with one wrong letter, Nochmal zusammen when it is not the spelling', () => {
    const offlineDistance = DEFAULT_APP_CONFIG.thresholds.offlineMaximumLevenshteinDistance;
    expect(evaluateAgainstAcceptedAnswers('double v e b e r', WEBER, functionWordSet, offlineDistance).guidedResult.resultType).toBe('perfekt');

    const oneWrongLetter = evaluateAgainstAcceptedAnswers('double v e p e r', WEBER, functionWordSet, offlineDistance).guidedResult;
    expect(oneWrongLetter.resultType).toBe('fast');
    expect(oneWrongLetter.wordToImprove).toBe('B');
    expect(oneWrongLetter.displayedWords.map((displayedWord) => displayedWord.displayStatus)).toEqual(['good', 'good', 'improve', 'good', 'good']);

    expect(evaluateAgainstAcceptedAnswers('je m appelle Katrin', WEBER, functionWordSet, offlineDistance).guidedResult.resultType).toBe('nochmalZusammen');
    expect(evaluateAgainstAcceptedAnswers('v e r', WEBER, functionWordSet, offlineDistance).guidedResult.resultType).toBe('nochmalZusammen');
  });

  it('ordinary accepted answers are still compared word by word', () => {
    expect(evaluateAgainstAcceptedAnswers('je suis allemande', ACCEPTED_ANSWERS, functionWordSet, 1).guidedResult.displayedWords.map((word) => word.displayWord)).toEqual([
      'Je',
      'suis',
      'allemande.',
    ]);
  });

  it('uses the build-time calibration of a reference Katrins Satz, and none before the first build', () => {
    expect(toReferenceCalibration({ referenceWordScores: [{ word: 'Double', accuracyScore: 70 }] })).toEqual([{ normalizedWord: 'double', accuracyScore: 70 }]);
    expect(toReferenceCalibration({})).toBeNull();
  });
});

describe('free answers offline (PRD 4.5)', () => {
  it('needs two words and the required words', () => {
    expect(judgeOfflineOpenAnswer('Katrin', 2, [])).toBe('tooShort');
    expect(judgeOfflineOpenAnswer("Je m'appelle Katrin", 2, [])).toBe('enoughWords');
    expect(judgeOfflineOpenAnswer('Je suis à Lyon', 2, ['parce que'])).toBe('missingRequiredWords');
  });

  it('never repeats the same encouragement twice in a row', () => {
    const firstEncouragement = pickEncouragementTemplate(null, () => 0);
    const secondEncouragement = pickEncouragementTemplate(firstEncouragement.templateNumber, () => 0);
    expect(secondEncouragement.templateNumber).not.toBe(firstEncouragement.templateNumber);
    expect(secondEncouragement.message.length).toBeGreaterThan(0);
  });
});

describe('practice state and build-time calibration', () => {
  it('counts attempts and keeps the online history for the consistency rule', () => {
    let practiceState = recordPracticeAttempt(EMPTY_EXERCISE_PRACTICE_STATE, 12, [{ normalizedWord: 'bonjour', accuracyScore: 40, wasOmitted: false }]);
    practiceState = recordPracticeAttempt(practiceState, 14, null);
    expect(practiceState.attemptCount).toBe(2);
    expect(practiceState.lastTemplateNumber).toBe(14);
    expect(practiceState.onlineAttemptHistory).toHaveLength(1);
  });

  it('turns the reference scores from content:build into calibration (words < 85 are never flagged)', () => {
    expect(toReferenceCalibration({ referenceWordScores: [] })).toBeNull();
    const referenceCalibration = toReferenceCalibration({
      referenceWordScores: [
        { word: 'Vous', accuracyScore: 70 },
        { word: 'êtes', accuracyScore: 95 },
      ],
    });
    expect(isWordExemptByCalibration(0, 'vous', referenceCalibration, 85)).toBe(true);
    expect(isWordExemptByCalibration(1, 'etes', referenceCalibration, 85)).toBe(false);
  });
});

describe('interface texts', () => {
  it('are German only (no Spanish in the app outside debug mode)', () => {
    const collectTexts = (textValue: unknown): string[] =>
      typeof textValue === 'string'
        ? [textValue]
        : typeof textValue === 'function'
          ? [String((textValue as (...args: unknown[]) => unknown)(1, 2))]
          : typeof textValue === 'object' && textValue !== null
            ? Object.values(textValue).flatMap(collectTexts)
            : [];
    const allTexts = collectTexts(germanTexts).join('\n');
    // "los" is left out on purpose: it is German too («Los geht’s»).
    expect(allTexts).not.toMatch(/[ñ¿¡]|\b(el|las|una|por favor|lección|ajustes)\b/i);
  });
});

describe('debug panel: full JSON of an attempt (to send the Weber test attempts)', () => {
  it('shares the whole Azure response, not only the first 700 characters shown', () => {
    const longResponse = { words: Array.from({ length: 40 }, (_, wordIndex) => ({ word: `mot${wordIndex}`, accuracyScore: 90, errorType: 'None' })) };
    const sharedText = buildSharedDebugEntryText({
      entryId: 1,
      timestamp: '10:00:00',
      cardName: 'Katrins Satz ep06-l1/weber-buchstabieren',
      usedMode: 'online',
      latencyMilliseconds: 812,
      succeeded: true,
      rawResponseBody: longResponse,
      errorText: null,
      additionalInfo: { evaluation: 'reference' },
    });
    expect(sharedText.length).toBeGreaterThan(700);
    expect(JSON.parse(sharedText)).toMatchObject({ cardName: 'Katrins Satz ep06-l1/weber-buchstabieren', evaluation: 'reference', response: longResponse });
  });
});
