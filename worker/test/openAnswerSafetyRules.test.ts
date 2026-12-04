import { describe, expect, it } from 'vitest';
import {
  applyOpenAnswerSafetyRules,
  assessOpenAnswerWithSafetyRules,
  differsOnlyByRecognizerHomophones,
  isRepetitionOfQuestion,
  onlyAddsWordsAroundAnswer,
} from '../src/languageModels/openAnswerSafetyRules';
import { buildEvaluationRequest, findExpectationProblems, PROMPT_EVALUATION_CASES } from '../src/languageModels/promptEvaluationCases';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

const QUESTION = "Claire : Qu'est-ce que tu manges ce soir ?";
const caseNamed = (caseName: string) => PROMPT_EVALUATION_CASES.find((evaluationCase) => evaluationCase.caseName === caseName)!;

describe('recognizer homophones', () => {
  it('treats „il n\'est a rien" and „il n\'y a rien" as the same', () => {
    expect(differsOnlyByRecognizerHomophones("je ne sais pas il n'est a rien dans le frigo", "Je ne sais pas, il n'y a rien dans le frigo.")).toBe(true);
    expect(differsOnlyByRecognizerHomophones('il et grand', 'Il est grand.')).toBe(true);
    expect(differsOnlyByRecognizerHomophones('je vais a paris', 'Je vais à Paris.')).toBe(true);
  });

  it('keeps real grammar errors', () => {
    expect(differsOnlyByRecognizerHomophones('ce soir je manger du poulet', 'Ce soir, je mange du poulet.')).toBe(false);
    expect(differsOnlyByRecognizerHomophones('je mange un pomme', 'Je mange une pomme.')).toBe(false);
  });

  it('drops the exact correction Workers AI made in eval run 1', () => {
    const request = buildEvaluationRequest(caseNamed('recognizer homophone'));
    const feedback = applyOpenAnswerSafetyRules(
      {
        isMeaningfulAnswer: true,
        praiseGerman: 'Du hast gut erklärt, was du hast.',
        correctionGerman: 'Du kannst auch sagen: „Il n\'y a rien“',
        correctedSentence: "je ne sais pas il n'y a rien dans le frigo",
        resultType: 'fast',
        exampleSuggestion: null,
      },
      request,
    );
    expect(findExpectationProblems(feedback, caseNamed('recognizer homophone').expectation)).toEqual([]);
  });
});

describe('style hints are not errors', () => {
  it('drops a "correction" that only adds words before or after the answer', () => {
    expect(onlyAddsWordsAroundAnswer('je vais manger un hamburger au centre commercial', 'Ce soir, je vais manger un hamburger au centre commercial.')).toBe(true);
  });

  it('keeps corrections that change or insert words inside the answer', () => {
    expect(onlyAddsWordsAroundAnswer('je mange pomme', 'Je mange une pomme.')).toBe(false);
    expect(onlyAddsWordsAroundAnswer('elle va manger un hamburger', 'Je vais manger un hamburger.')).toBe(false);
  });

  it('turns the Llama answer from eval run 2 into perfekt', () => {
    const feedback = applyOpenAnswerSafetyRules(
      {
        isMeaningfulAnswer: true,
        praiseGerman: 'Dein Satz ist gut!',
        correctionGerman: "Du könntest auch 'ce soir' hinzufügen",
        correctedSentence: 'Ce soir, je vais manger un hamburger au centre commercial',
        resultType: 'fast',
        exampleSuggestion: null,
      },
      buildEvaluationRequest(caseNamed('on topic, correct (hamburger)')),
    );
    expect(findExpectationProblems(feedback, caseNamed('on topic, correct (hamburger)').expectation)).toEqual([]);
  });
});

describe('repeated question', () => {
  it('detects a repetition, with or without the speaker name', () => {
    expect(isRepetitionOfQuestion(QUESTION, "qu'est-ce que tu manges ce soir")).toBe(true);
    expect(isRepetitionOfQuestion(QUESTION, 'tu manges ce soir')).toBe(true);
  });

  it('does not treat real answers as repetitions', () => {
    expect(isRepetitionOfQuestion(QUESTION, 'ce soir je mange du riz avec un œuf')).toBe(false);
    expect(isRepetitionOfQuestion(QUESTION, 'des pâtes')).toBe(false);
    expect(isRepetitionOfQuestion(QUESTION, 'ce soir')).toBe(false);
  });

  it('answers without calling any model and passes the evaluation case', async () => {
    const languageModel = new ScriptedLanguageModel('workersAi', []);
    const evaluationCase = caseNamed('repeats the question');
    const outcome = await assessOpenAnswerWithSafetyRules([{ languageModel, dailyRequestLimit: null }], buildEvaluationRequest(evaluationCase), {
      usageStore: new InMemoryUsageStore(),
    });
    expect(languageModel.receivedRequests).toHaveLength(0);
    expect(outcome.languageModelProvider).toBe('rules');
    expect(findExpectationProblems(outcome.feedback, evaluationCase.expectation)).toEqual([]);
  });
});

describe('not meaningful answers always get the example as an idea', () => {
  it('puts the suggested answer into exampleSuggestion without touching the German praise', async () => {
    const languageModel = new ScriptedLanguageModel('workersAi', [
      answerStep({ isMeaningfulAnswer: false, praiseGerman: 'Du hast zwei Hobbys genannt.', correctionGerman: null, correctedSentence: null, resultType: 'nochmalZusammen' }),
    ]);
    const outcome = await assessOpenAnswerWithSafetyRules([{ languageModel, dailyRequestLimit: null }], buildEvaluationRequest(caseNamed('unrelated answer')), {
      usageStore: new InMemoryUsageStore(),
    });
    expect(outcome.feedback.praiseGerman).toBe('Du hast zwei Hobbys genannt.');
    expect(outcome.feedback.exampleSuggestion).toBe('Ce soir, je mange du riz avec un œuf.');
  });

  it('leaves meaningful answers and real corrections untouched', () => {
    const feedback = {
      isMeaningfulAnswer: true,
      praiseGerman: 'Gut!',
      correctionGerman: 'Nach „je" sagt man „mange".',
      correctedSentence: 'Ce soir, je mange du poulet.',
      resultType: 'fast' as const,
      exampleSuggestion: null,
    };
    expect(applyOpenAnswerSafetyRules(feedback, buildEvaluationRequest(caseNamed('clear error')))).toEqual(feedback);
  });
});
