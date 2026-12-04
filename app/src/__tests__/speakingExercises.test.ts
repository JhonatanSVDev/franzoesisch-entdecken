import { germanTexts } from '../i18n/de';
import { DEFAULT_APP_CONFIG } from '../practice/appConfig';
import { buildNoteForOpenKatrinsSatz, evaluateAgainstAcceptedAnswers, findMissingRequiredWords } from '../practice/katrinsSatzEvaluation';
import { judgeOfflineOpenAnswer, pickEncouragementTemplate } from '../practice/openAnswerEvaluation';
import { EMPTY_EXERCISE_PRACTICE_STATE, recordPracticeAttempt } from '../practice/practiceState';
import { toReferenceCalibration } from '../practice/referenceScores';
import { buildFunctionWordSet } from '../practice/scoring/functionWords';
import { isWordExemptByCalibration } from '../practice/scoring/referenceCalibration';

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
