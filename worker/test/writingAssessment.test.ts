import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseWritingRequest } from '../src/languageModels/parseWritingRequest';
import {
  buildWritingEvaluationRequest,
  findExpectationProblems,
  WRITING_EVALUATION_CASES,
  WRITING_EVALUATION_REQUEST,
  type EvaluatedFeedback,
} from '../src/languageModels/promptEvaluationCases';
import { NEUTRAL_FALLBACK_FEEDBACK } from '../src/languageModels/validateOpenAnswerFeedback';
import {
  buildWritingSystemInstruction,
  buildWritingUserMessage,
  MAXIMUM_WRITTEN_TEXT_CHARACTERS,
  OMITTED_MIDDLE_MARKER,
  trimWrittenTextForModel,
  WRITTEN_TEXT_HEAD_CHARACTERS,
  WRITTEN_TEXT_TAIL_CHARACTERS,
} from '../src/languageModels/writingPrompt';
import {
  applyWritingSafetyRules,
  assessWritingWithSafetyRules,
  differsOnlyByTypingDetails,
  MESSAGE_COPIED_PRAISE,
  WRITING_FALLBACK_FEEDBACK,
  WRITING_PROVIDER_TIMEOUT_MILLISECONDS,
} from '../src/languageModels/writingSafetyRules';
import { answerStep, failStep, hangStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

const options = () => ({ usageStore: new InMemoryUsageStore(), timeoutMilliseconds: 50, retryDelayMilliseconds: 1 });
const chainWith = (languageModel: ScriptedLanguageModel) => [{ languageModel, dailyRequestLimit: null }];

/** What a well-behaved model answers for each writing case (the mocked provider plays it back). */
const WELL_BEHAVED_ANSWERS: Record<string, EvaluatedFeedback> = {
  'writing: correct': { isMeaningfulAnswer: true, praiseGerman: 'Sehr schön, „avec plaisir" ist perfekt!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'writing: no accents': { isMeaningfulAnswer: true, praiseGerman: 'Toll, eine freundliche Antwort!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'writing: different valid content': { isMeaningfulAnswer: true, praiseGerman: 'Gut, du sagst höflich ab!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'writing: one clear error': {
    isMeaningfulAnswer: true,
    praiseGerman: 'Schön, du nimmst die Einladung an!',
    correctionGerman: 'Bei „je" heißt es „je viens".',
    correctedSentence: 'Je viens demain.',
    resultType: 'fast',
  },
  'writing: unrelated text': { isMeaningfulAnswer: false, praiseGerman: 'Schön, dass du auf Französisch schreibst!', correctionGerman: null, correctedSentence: null, resultType: 'nochmalZusammen' },
  'writing: formal e-mail, complete': { isMeaningfulAnswer: true, praiseGerman: 'Sehr höflich, mit Anrede und Gruß!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
  'writing: formal e-mail without greeting': {
    isMeaningfulAnswer: true,
    praiseGerman: 'Deine Bitte ist klar und höflich!',
    correctionGerman: 'Eine formelle E-Mail beginnt mit einer Anrede.',
    correctedSentence: 'Monsieur,',
    resultType: 'fast',
  },
  'writing: formal e-mail without closing': {
    isMeaningfulAnswer: true,
    praiseGerman: 'Schöne Anrede und klare Bitte!',
    correctionGerman: 'Am Ende fehlt noch ein formeller Gruß.',
    correctedSentence: 'Cordialement,',
    resultType: 'fast',
  },
};

describe('writing prompt', () => {
  const systemInstruction = buildWritingSystemInstruction();

  it('is in English, asks for German-only output and at most one correction', () => {
    expect(systemInstruction).toContain('You are a warm French teacher');
    expect(systemInstruction).toMatch(/ONLY in simple, friendly GERMAN/);
    expect(systemInstruction).toMatch(/At most ONE correction/);
  });

  it('never corrects accents (not even a/à) and accepts any fitting content', () => {
    expect(systemInstruction).toMatch(/NEVER correct accents/);
    expect(systemInstruction).toContain('a bientot');
    expect(systemInstruction).toMatch(/Any content that fits the task is valid/);
  });

  it(`cuts the learner text to ${MAXIMUM_WRITTEN_TEXT_CHARACTERS} characters`, () => {
    const userMessage = buildWritingUserMessage({ ...WRITING_EVALUATION_REQUEST, learnerText: 'Merci beaucoup ! '.repeat(60) });
    const textLine = userMessage.split('\n').at(-1) ?? '';
    expect(textLine.length).toBeLessThanOrEqual("Learner's text: ".length + MAXIMUM_WRITTEN_TEXT_CHARACTERS + OMITTED_MIDDLE_MARKER.length);
  });

  it('keeps the first 200 and the last 100 characters, so greeting and closing of a long e-mail reach the model', () => {
    expect(WRITTEN_TEXT_HEAD_CHARACTERS + WRITTEN_TEXT_TAIL_CHARACTERS).toBe(MAXIMUM_WRITTEN_TEXT_CHARACTERS);
    const longEmail = `Monsieur, ${'je vous écris pour ma location. '.repeat(20)}Je vous remercie par avance. Cordialement, Katrin Weber`;
    const shortened = trimWrittenTextForModel(longEmail);
    expect(shortened.startsWith('Monsieur, je vous écris')).toBe(true);
    expect(shortened.endsWith('Cordialement, Katrin Weber')).toBe(true);
    expect(shortened).toBe(`${longEmail.slice(0, 200)}${OMITTED_MIDDLE_MARKER}${longEmail.slice(-100)}`);
    expect(trimWrittenTextForModel(shortened)).toBe(shortened);
    expect(trimWrittenTextForModel('  Avec plaisir !  ')).toBe('Avec plaisir !');
    expect(trimWrittenTextForModel('a'.repeat(300))).toBe('a'.repeat(300));
    const withEmoji = trimWrittenTextForModel(`${'😀'.repeat(250)}${'b'.repeat(100)}`);
    expect(Array.from(withEmoji).slice(0, 200).every((character) => character === '😀')).toBe(true);
    expect(buildWritingSystemInstruction()).toContain('[…]');
  });

  it('passes the writing criteria to the model: a missing formal greeting or closing is the one correction', () => {
    const writingCriteria = 'Formal register: «vous», «Monsieur», «Cordialement»; no «Salut», no «Bisous».';
    const userMessage = buildWritingUserMessage({ ...WRITING_EVALUATION_REQUEST, learnerText: 'Bonjour Monsieur, je reste.', writingCriteria });
    expect(userMessage).toContain(`Writing criteria from the lesson author (check them too): ${writingCriteria}`);
    expect(userMessage).toMatch(/lacks the formal greeting or the formal closing.*ONE correction/);
    expect(userMessage.indexOf('Writing criteria')).toBeLessThan(userMessage.indexOf("Learner's text"));
    expect(buildWritingUserMessage({ ...WRITING_EVALUATION_REQUEST, learnerText: 'Oui' })).not.toContain('Writing criteria');
    expect(buildWritingUserMessage({ ...WRITING_EVALUATION_REQUEST, learnerText: 'Oui', writingCriteria: 'x'.repeat(1500) })).not.toContain('x'.repeat(401));
  });

  it('gives the model the task, the received message and the examples', () => {
    const userMessage = buildWritingUserMessage(buildWritingEvaluationRequest(WRITING_EVALUATION_CASES[0]!));
    expect(userMessage).toContain('Antworte Claire kurz');
    expect(userMessage).toContain('Bonsoir Katrin');
    expect(userMessage).toContain('Example answers (only ideas)');
  });
});

describe('typing details are not errors', () => {
  it('ignores accents, case and punctuation', () => {
    expect(differsOnlyByTypingDetails('oui avec plaisir merci claire je prends un cafe', 'Je prends un café.')).toBe(true);
    expect(differsOnlyByTypingDetails("j'ai visite le vieux lyon", "J'ai visité le Vieux Lyon.")).toBe(true);
  });

  it('treats a/à like any other accent (merci, a bientot) but keeps real errors', () => {
    expect(differsOnlyByTypingDetails('merci, a bientot', 'Merci, à bientôt !')).toBe(true);
    expect(differsOnlyByTypingDetails('ou est la boulangerie', 'Où est la boulangerie ?')).toBe(true);
    expect(differsOnlyByTypingDetails('je venir demain', 'Je viens demain.')).toBe(false);
    expect(differsOnlyByTypingDetails('je mange un pomme', 'Je mange une pomme.')).toBe(false);
  });

  it('drops an accent-only correction from the model', () => {
    const feedback = applyWritingSafetyRules(
      { isMeaningfulAnswer: true, praiseGerman: 'Gut!', correctionGerman: 'Man schreibt „café".', correctedSentence: 'Je prends un café.', resultType: 'fast', exampleSuggestion: null },
      { ...WRITING_EVALUATION_REQUEST, learnerText: 'oui je prends un cafe' },
    );
    expect(feedback).toMatchObject({ resultType: 'perfekt', correctionGerman: null, correctedSentence: null });
  });
});

describe.each(WRITING_EVALUATION_CASES.map((writingCase) => [writingCase.caseName, writingCase] as const))('%s (mocked provider)', (caseName, writingCase) => {
  it('sends the text to the provider and accepts a well-behaved answer', async () => {
    const mockedProvider = new ScriptedLanguageModel('workersAi', [answerStep(WELL_BEHAVED_ANSWERS[caseName])]);
    const chainOutcome = await assessWritingWithSafetyRules(chainWith(mockedProvider), buildWritingEvaluationRequest(writingCase), options());
    expect(mockedProvider.receivedPrompts[0]?.userMessage).toContain(writingCase.learnerText);
    expect(findExpectationProblems(chainOutcome.feedback, writingCase.expectation)).toEqual([]);
  });
});

describe('assessWritingWithSafetyRules', () => {
  it('offers the first model answer as an idea for an unrelated text', async () => {
    const mockedProvider = new ScriptedLanguageModel('workersAi', [answerStep(WELL_BEHAVED_ANSWERS['writing: unrelated text'])]);
    const chainOutcome = await assessWritingWithSafetyRules(chainWith(mockedProvider), { ...WRITING_EVALUATION_REQUEST, learnerText: "J'aime le football." }, options());
    expect(chainOutcome.feedback.exampleSuggestion).toBe(WRITING_EVALUATION_REQUEST.modelAnswers[0]);
  });

  it('answers a copied message without calling a model', async () => {
    const mockedProvider = new ScriptedLanguageModel('workersAi', []);
    const chainOutcome = await assessWritingWithSafetyRules(
      chainWith(mockedProvider),
      { ...WRITING_EVALUATION_REQUEST, learnerText: 'Vous voulez prendre un café chez moi demain à 10 h ?' },
      options(),
    );
    expect(mockedProvider.callCount).toBe(0);
    expect(chainOutcome.languageModelProvider).toBe('rules');
    expect(chainOutcome.feedback).toMatchObject({ isMeaningfulAnswer: false, praiseGerman: MESSAGE_COPIED_PRAISE });
  });

  it('never sends more than 300 characters of learner text', async () => {
    const mockedProvider = new ScriptedLanguageModel('workersAi', [answerStep(WELL_BEHAVED_ANSWERS['writing: correct'])]);
    await assessWritingWithSafetyRules(chainWith(mockedProvider), { ...WRITING_EVALUATION_REQUEST, learnerText: `Oui ! ${'x'.repeat(1000)}` }, options());
    const textLine = mockedProvider.receivedPrompts[0]?.userMessage.split('\n').at(-1) ?? '';
    expect(textLine.length).toBeLessThanOrEqual("Learner's text: ".length + MAXIMUM_WRITTEN_TEXT_CHARACTERS + OMITTED_MIDDLE_MARKER.length);
  });

  it('falls back to neutral praise when every provider fails', async () => {
    const mockedProvider = new ScriptedLanguageModel('workersAi', [failStep('Workers AI: 4006 daily free allocation used up')]);
    const chainOutcome = await assessWritingWithSafetyRules(chainWith(mockedProvider), buildWritingEvaluationRequest(WRITING_EVALUATION_CASES[0]!), options());
    expect(chainOutcome.usedFallbackFeedback).toBe(true);
    expect(chainOutcome.feedback).toEqual(WRITING_FALLBACK_FEEDBACK);
    expect(chainOutcome.feedback.praiseGerman).toContain('geschrieben');
    expect(chainOutcome.feedback.praiseGerman).not.toContain('Sprechen');
    expect({ ...chainOutcome.feedback, praiseGerman: NEUTRAL_FALLBACK_FEEDBACK.praiseGerman }).toEqual(NEUTRAL_FALLBACK_FEEDBACK);
  });
});

describe('time limit for written texts (formal e-mail measured at 2–4.5 s on Workers AI)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const slowModelAnswering = (rawFeedback: unknown, delayMilliseconds: number) => ({
    providerName: 'workersAi' as const,
    generateFeedback: () => new Promise<{ rawFeedback: unknown; tokenUsage: null }>((resolve) => setTimeout(() => resolve({ rawFeedback, tokenUsage: null }), delayMilliseconds)),
  });

  it('waits longer than the 4 s of speaking: an answer after 5 s is used', async () => {
    vi.useFakeTimers();
    const slowModel = slowModelAnswering(WELL_BEHAVED_ANSWERS['writing: correct'], 5000);
    const pendingOutcome = assessWritingWithSafetyRules([{ languageModel: slowModel, dailyRequestLimit: null }], buildWritingEvaluationRequest(WRITING_EVALUATION_CASES[0]!), {
      usageStore: new InMemoryUsageStore(),
      retryDelayMilliseconds: 1,
    });
    await vi.advanceTimersByTimeAsync(5000);
    const chainOutcome = await pendingOutcome;
    expect(chainOutcome.usedFallbackFeedback).toBe(false);
    expect(WRITING_PROVIDER_TIMEOUT_MILLISECONDS).toBeGreaterThan(5000);
    expect(WRITING_PROVIDER_TIMEOUT_MILLISECONDS).toBeLessThan(12_000); // the app gives up after 12 s
  });

  it('still gives up after the writing time limit', async () => {
    vi.useFakeTimers();
    const pendingOutcome = assessWritingWithSafetyRules(chainWith(new ScriptedLanguageModel('workersAi', [hangStep()])), buildWritingEvaluationRequest(WRITING_EVALUATION_CASES[0]!), {
      usageStore: new InMemoryUsageStore(),
      retryDelayMilliseconds: 1,
    });
    await vi.advanceTimersByTimeAsync(WRITING_PROVIDER_TIMEOUT_MILLISECONDS + 10);
    const chainOutcome = await pendingOutcome;
    expect(chainOutcome.usedFallbackFeedback).toBe(true);
    expect(chainOutcome.providerFailures[0]?.reason).toContain(`timeout after ${WRITING_PROVIDER_TIMEOUT_MILLISECONDS} ms`);
  });
});

describe('POST /assess-writing body', () => {
  it('accepts a valid body and trims the text', () => {
    expect(parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: ['Oui.'], learnerText: '  Oui merci  ', receivedMessage: '' })).toEqual({
      taskGerman: 'Antworte.',
      modelAnswers: ['Oui.'],
      learnerText: 'Oui merci',
    });
  });

  it('reads optional writing criteria, within the same limits as the other lesson fields', () => {
    const body = { taskGerman: 'Schreib eine E-Mail.', modelAnswers: [], learnerText: 'Monsieur, …' };
    expect(parseWritingRequest({ ...body, writingCriteria: ' Formal register. ' }).writingCriteria).toBe('Formal register.');
    expect(parseWritingRequest({ ...body, writingCriteria: '' })).not.toHaveProperty('writingCriteria');
    expect(parseWritingRequest(body)).not.toHaveProperty('writingCriteria');
    expect(() => parseWritingRequest({ ...body, writingCriteria: 'x'.repeat(2001) })).toThrow(/writingCriteria/);
    expect(() => parseWritingRequest({ ...body, writingCriteria: 42 })).toThrow(/writingCriteria/);
  });

  it('rejects empty texts and wrong types', () => {
    expect(() => parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: [], learnerText: '   ' })).toThrow(/empty/);
    expect(() => parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: 'Oui', learnerText: 'Oui' })).toThrow();
    expect(() => parseWritingRequest({ modelAnswers: [], learnerText: 'Oui' })).toThrow(/taskGerman/);
    expect(() => parseWritingRequest(['Oui'])).toThrow();
  });
});
