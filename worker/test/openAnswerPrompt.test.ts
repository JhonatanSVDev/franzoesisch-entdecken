import { describe, expect, it } from 'vitest';
import { runLanguageModelChain } from '../src/languageModels/languageModelChain';
import {
  buildOpenAnswerSystemInstruction,
  buildOpenAnswerUserMessage,
  MAXIMUM_TRANSCRIPT_CHARACTERS,
} from '../src/languageModels/openAnswerPrompt';
import { buildEvaluationRequest, findExpectationProblems, PROMPT_EVALUATION_CASES } from '../src/languageModels/promptEvaluationCases';
import { readWorkersAiOutput } from '../src/languageModels/workersAiFeedbackModel';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

/** What a well-behaved model answers for each of the 6 cases (the real check is `npm run eval:prompt`). */
const WELL_BEHAVED_ANSWERS: Record<string, unknown> = {
  'suggested answer': { isMeaningfulAnswer: true, praiseGerman: 'Wunderbar, ein ganzer Satz!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'valid alternative': { isMeaningfulAnswer: true, praiseGerman: 'Lecker, „des pâtes" passt super!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'clear error': {
    isMeaningfulAnswer: true,
    praiseGerman: 'Schön, „du poulet" ist richtig.',
    correctionGerman: 'Nach „je" sagt man „mange".',
    correctedSentence: 'Ce soir, je mange du poulet.',
    resultType: 'fast',
  },
  'recognizer homophone': { isMeaningfulAnswer: true, praiseGerman: 'Gut gesagt, das ist eine ehrliche Antwort!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'repeats the question': {
    isMeaningfulAnswer: false,
    praiseGerman: 'Schön ausgesprochen! Sag es jetzt mit eigenen Worten, z. B. „du riz avec un œuf".',
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'nochmalZusammen',
  },
  'unrelated answer': { isMeaningfulAnswer: false, praiseGerman: 'Toller Satz! Erzähl mir noch, was du heute isst.', correctionGerman: null, correctedSentence: null, resultType: 'nochmalZusammen' },
};

describe('prompt rules', () => {
  const systemInstruction = buildOpenAnswerSystemInstruction('de');

  it('tells the model not to correct recognizer homophones', () => {
    expect(systemInstruction).toContain('Homophone');
    expect(systemInstruction).toContain("il n'y a rien");
  });

  it('handles repeated questions and unrelated answers', () => {
    expect(systemInstruction).toMatch(/Wiederholt die Lernende nur die Frage/);
    expect(systemInstruction).toMatch(/eigenen Worten/);
  });

  it('keeps the existing rules: one correction at most, no grades, never „falsch"', () => {
    expect(systemInstruction).toMatch(/höchstens EINEN/);
    expect(systemInstruction).toMatch(/Keine Noten/);
    expect(systemInstruction).toContain('falsch');
  });

  it('stays compact (cost)', () => {
    expect(systemInstruction.length).toBeLessThan(2200);
  });

  it(`trims the transcript to ${MAXIMUM_TRANSCRIPT_CHARACTERS} characters`, () => {
    const veryLongTranscript = 'je mange '.repeat(200);
    const userMessage = buildOpenAnswerUserMessage({ ...buildEvaluationRequest(PROMPT_EVALUATION_CASES[0]!), learnerTranscript: veryLongTranscript });
    const transcriptLine = userMessage.split('\n').at(-1) ?? '';
    expect(transcriptLine.length).toBeLessThanOrEqual('Transkription der Lernenden: '.length + MAXIMUM_TRANSCRIPT_CHARACTERS);
  });
});

describe.each(PROMPT_EVALUATION_CASES.map((evaluationCase) => [evaluationCase.caseName, evaluationCase] as const))(
  'prompt case: %s (mocked provider)',
  (caseName, evaluationCase) => {
    it('passes the transcript to the provider and accepts a well-behaved answer', async () => {
      const mockedProvider = new ScriptedLanguageModel('workersAi', [answerStep(WELL_BEHAVED_ANSWERS[caseName])]);
      const chainOutcome = await runLanguageModelChain([{ languageModel: mockedProvider, dailyRequestLimit: null }], buildEvaluationRequest(evaluationCase), {
        usageStore: new InMemoryUsageStore(),
      });
      expect(mockedProvider.receivedRequests[0]?.learnerTranscript).toBe(evaluationCase.learnerTranscript);
      expect(findExpectationProblems(chainOutcome.feedback, evaluationCase.expectation)).toEqual([]);
    });
  },
);

describe('expectation checker catches bad model behaviour', () => {
  const caseByName = (caseName: string) => PROMPT_EVALUATION_CASES.find((evaluationCase) => evaluationCase.caseName === caseName)!;

  it('flags a "correction" of a recognizer homophone', () => {
    const problems = findExpectationProblems(
      { isMeaningfulAnswer: true, praiseGerman: 'Gut!', correctionGerman: 'Man sagt „il n\'y a".', correctedSentence: "Il n'y a rien.", resultType: 'fast' },
      caseByName('recognizer homophone').expectation,
    );
    expect(problems.length).toBeGreaterThan(0);
  });

  it('flags a repeated question accepted as a real answer', () => {
    const problems = findExpectationProblems(
      { isMeaningfulAnswer: true, praiseGerman: 'Perfekt!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
      caseByName('repeats the question').expectation,
    );
    expect(problems).toEqual(expect.arrayContaining([expect.stringMatching(/isMeaningfulAnswer/)]));
  });
});

describe('Workers AI output shapes', () => {
  it('reads an already-parsed JSON response', () => {
    expect(readWorkersAiOutput({ response: { resultType: 'fast' }, usage: { prompt_tokens: 10, completion_tokens: 5 } })).toEqual({
      rawFeedback: { resultType: 'fast' },
      tokenUsage: { inputTokens: 10, outputTokens: 5 },
    });
  });

  it('reads a JSON string response', () => {
    expect(readWorkersAiOutput({ response: '{"resultType":"perfekt"}' }).rawFeedback).toEqual({ resultType: 'perfekt' });
  });

  it('reads an OpenAI-like choices response', () => {
    expect(readWorkersAiOutput({ choices: [{ message: { content: '{"a":1}' } }] }).rawFeedback).toEqual({ a: 1 });
  });

  it('throws when there is no text', () => {
    expect(() => readWorkersAiOutput({})).toThrow();
  });
});
