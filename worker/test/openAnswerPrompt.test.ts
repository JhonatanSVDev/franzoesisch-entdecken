import { describe, expect, it } from 'vitest';
import {
  buildOpenAnswerSystemInstruction,
  buildOpenAnswerUserMessage,
  MAXIMUM_REFERENCE_CHARACTERS,
  MAXIMUM_TRANSCRIPT_CHARACTERS,
} from '../src/languageModels/openAnswerPrompt';
import { assessOpenAnswerWithSafetyRules } from '../src/languageModels/openAnswerSafetyRules';
import { buildEvaluationRequest, findExpectationProblems, PROMPT_EVALUATION_CASES } from '../src/languageModels/promptEvaluationCases';
import { readWorkersAiOutput } from '../src/languageModels/workersAiFeedbackModel';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

/** What a well-behaved model answers for each case (the real check is `npm run eval:prompt`). */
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
  'filler only': { isMeaningfulAnswer: false, praiseGerman: 'Schön, dass du etwas gesagt hast!', correctionGerman: null, correctedSentence: null, resultType: 'nochmalZusammen' },
  'on topic, correct (hamburger)': { isMeaningfulAnswer: true, praiseGerman: 'Toll, ein ganzer Satz mit „je vais"!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'on topic, wrong person': {
    isMeaningfulAnswer: true,
    praiseGerman: 'Super, „un hamburger" passt genau zur Frage!',
    correctionGerman: 'Wenn du von dir sprichst, sag „je vais" statt „elle va".',
    correctedSentence: 'Je vais manger un hamburger au centre commercial.',
    resultType: 'fast',
  },
  'unrelated answer': { isMeaningfulAnswer: false, praiseGerman: 'Toller Satz! Erzähl mir noch, was du heute isst.', correctionGerman: null, correctedSentence: null, resultType: 'nochmalZusammen' },
};

describe('prompt rules', () => {
  const systemInstruction = buildOpenAnswerSystemInstruction();

  it('is written in English and demands German-only feedback', () => {
    expect(systemInstruction).toMatch(/^You are a warm French teacher/);
    expect(systemInstruction).toMatch(/ONLY in simple, friendly GERMAN/);
  });

  it('defines the three cases and prefers "on topic with an error" when in doubt', () => {
    expect(systemInstruction).toMatch(/OFF TOPIC/);
    expect(systemInstruction).toMatch(/ON TOPIC WITH ONE ERROR/);
    expect(systemInstruction).toMatch(/ON TOPIC AND CORRECT/);
    expect(systemInstruction).toMatch(/hesitate between case 1 and case 2, choose case 2/);
    expect(systemInstruction).toContain('Je vais manger un hamburger');
  });

  it('tells the model not to correct recognizer homophones', () => {
    expect(systemInstruction).toContain('homophone');
    expect(systemInstruction).toContain("il n'y a rien");
  });

  it('keeps the existing rules: one correction at most, no grades, never „falsch"', () => {
    expect(systemInstruction).toMatch(/At most ONE correction/);
    expect(systemInstruction).toMatch(/No grades/);
    expect(systemInstruction).toContain('falsch');
  });

  it('stays compact (cost)', () => {
    expect(systemInstruction.length).toBeLessThan(2600);
  });

  it(`trims the transcript to ${MAXIMUM_TRANSCRIPT_CHARACTERS} characters`, () => {
    const veryLongTranscript = 'je mange '.repeat(200);
    const userMessage = buildOpenAnswerUserMessage({ ...buildEvaluationRequest(PROMPT_EVALUATION_CASES[0]!), learnerTranscript: veryLongTranscript });
    const transcriptLine = userMessage.split('\n').at(-1) ?? '';
    expect(transcriptLine.length).toBeLessThanOrEqual("Learner's transcribed answer: ".length + MAXIMUM_TRANSCRIPT_CHARACTERS);
  });

  it(`cuts the question and the reference answer to ${MAXIMUM_REFERENCE_CHARACTERS} characters (her own speech in «Lies deine Rede vor!»)`, () => {
    expect(MAXIMUM_REFERENCE_CHARACTERS).toBe(600);
    const writtenSpeech = 'Chers voisins, merci pour tout ! '.repeat(40);
    const userMessage = buildOpenAnswerUserMessage({
      ...buildEvaluationRequest(PROMPT_EVALUATION_CASES[0]!),
      characterQuestion: 'Un discours ! '.repeat(80),
      suggestedAnswer: writtenSpeech,
    });
    const [questionLine = '', referenceLine = ''] = userMessage.split('\n');
    expect(questionLine.length).toBe("Character's question: ".length + MAXIMUM_REFERENCE_CHARACTERS);
    expect(referenceLine).toBe(`Example answer (only an idea): ${writtenSpeech.slice(0, MAXIMUM_REFERENCE_CHARACTERS)}`);
    const shortMessage = buildOpenAnswerUserMessage({ ...buildEvaluationRequest(PROMPT_EVALUATION_CASES[0]!), suggestedAnswer: 'Des pâtes.' });
    expect(shortMessage).toContain('Example answer (only an idea): Des pâtes.');
  });
});

describe.each(PROMPT_EVALUATION_CASES.map((evaluationCase) => [evaluationCase.caseName, evaluationCase] as const))(
  'prompt case: %s (mocked provider)',
  (caseName, evaluationCase) => {
    it('passes the transcript to the provider (unless a rule answers) and accepts a well-behaved answer', async () => {
      const mockedProvider = new ScriptedLanguageModel('workersAi', [answerStep(WELL_BEHAVED_ANSWERS[caseName])]);
      const chainOutcome = await assessOpenAnswerWithSafetyRules([{ languageModel: mockedProvider, dailyRequestLimit: null }], buildEvaluationRequest(evaluationCase), {
        usageStore: new InMemoryUsageStore(),
      });
      if (chainOutcome.languageModelProvider !== 'rules') {
        expect(mockedProvider.receivedPrompts[0]?.userMessage).toContain(evaluationCase.learnerTranscript);
      }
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

  it('adds the lesson note to the user message only when there is one', () => {
    const baseRequest = { characterQuestion: 'Claire : Et vous vous appelez comment ?', suggestedAnswer: "Je m'appelle Katrin.", learnerTranscript: "Je m'appelle Anne." };
    expect(buildOpenAnswerUserMessage(baseRequest)).not.toContain('Note from the lesson author');
    const userMessage = buildOpenAnswerUserMessage({ ...baseRequest, noteForModel: 'Any first name is a correct answer.' });
    expect(userMessage).toContain('Note from the lesson author (follow it): Any first name is a correct answer.');
    expect(buildOpenAnswerUserMessage({ ...baseRequest, noteForModel: 'x'.repeat(1000) }).length).toBeLessThan(userMessage.length + 450);
  });
});
