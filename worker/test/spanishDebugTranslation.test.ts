import { describe, expect, it } from 'vitest';
import { assessOpenAnswerWithSafetyRules } from '../src/languageModels/openAnswerSafetyRules';
import { buildOpenAnswerPrompt, OPEN_ANSWER_JSON_SCHEMA, SPANISH_DEBUG_RULE } from '../src/languageModels/openAnswerPrompt';
import { parseWritingRequest } from '../src/languageModels/parseWritingRequest';
import { validateOpenAnswerFeedback } from '../src/languageModels/validateOpenAnswerFeedback';
import { buildWritingPrompt } from '../src/languageModels/writingPrompt';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

const OPEN_REQUEST = {
  characterQuestion: 'Claire : Qu’est-ce que tu manges ce soir ?',
  suggestedAnswer: 'Je mange des pâtes.',
  learnerTranscript: 'Je mange une pizza.',
};

const MODEL_ANSWER = {
  isMeaningfulAnswer: true,
  praiseGerman: 'Sehr schön, du sagst klar, was du isst!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'perfekt',
};

describe('Spanish translation of the model feedback: only in the test mode', () => {
  it('without the test mode the prompt and the schema stay as they were (no extra tokens)', () => {
    const feedbackPrompt = buildOpenAnswerPrompt(OPEN_REQUEST);
    expect(feedbackPrompt.systemInstruction).not.toContain('Spanish"');
    expect(feedbackPrompt.systemInstruction).not.toContain(SPANISH_DEBUG_RULE);
    expect(feedbackPrompt.jsonSchema).toBe(OPEN_ANSWER_JSON_SCHEMA);
    const writingPrompt = buildWritingPrompt({ taskGerman: 'Antworte Claire.', modelAnswers: [], learnerText: 'Oui, à demain !' });
    expect(writingPrompt.systemInstruction).not.toContain(SPANISH_DEBUG_RULE);
    expect(writingPrompt.jsonSchema).toBe(OPEN_ANSWER_JSON_SCHEMA);
  });

  it('with the test mode the model is asked for the two Spanish fields', () => {
    const feedbackPrompt = buildOpenAnswerPrompt({ ...OPEN_REQUEST, includeSpanishDebug: true });
    expect(feedbackPrompt.systemInstruction).toContain(SPANISH_DEBUG_RULE);
    expect(feedbackPrompt.systemInstruction).toContain('"praiseSpanishDebug": string, "correctionSpanishDebug": string|null}');
    expect(feedbackPrompt.jsonSchema?.required).toEqual([...OPEN_ANSWER_JSON_SCHEMA.required, 'praiseSpanishDebug', 'correctionSpanishDebug']);
    const writingPrompt = buildWritingPrompt({ taskGerman: 'Antworte Claire.', modelAnswers: [], learnerText: 'Oui !', includeSpanishDebug: true });
    expect(writingPrompt.systemInstruction).toContain(SPANISH_DEBUG_RULE);
  });

  it('the writing request only turns it on with an explicit true', () => {
    const baseRequest = { taskGerman: 'Antworte Claire.', modelAnswers: [], learnerText: 'Oui !' };
    expect(parseWritingRequest(baseRequest).includeSpanishDebug).toBeUndefined();
    expect(parseWritingRequest({ ...baseRequest, includeSpanishDebug: 'yes' }).includeSpanishDebug).toBeUndefined();
    expect(parseWritingRequest({ ...baseRequest, includeSpanishDebug: true }).includeSpanishDebug).toBe(true);
  });

  it('maps each German text to its Spanish translation; a missing translation never costs the feedback', () => {
    const withTranslation = validateOpenAnswerFeedback({
      ...MODEL_ANSWER,
      resultType: 'fast',
      correctionGerman: 'Man sagt „une pizza“.',
      correctedSentence: 'Je mange une pizza.',
      praiseSpanishDebug: '¡Muy bien, dices claramente lo que comes!',
      correctionSpanishDebug: 'Se dice «une pizza».',
    });
    expect(withTranslation.isValid && withTranslation.feedback.spanishDebug).toEqual({
      'Sehr schön, du sagst klar, was du isst!': '¡Muy bien, dices claramente lo que comes!',
      'Man sagt „une pizza“.': 'Se dice «une pizza».',
    });
    const withoutTranslation = validateOpenAnswerFeedback({ ...MODEL_ANSWER, praiseSpanishDebug: 42 });
    expect(withoutTranslation.isValid).toBe(true);
    expect(withoutTranslation.isValid && 'spanishDebug' in withoutTranslation.feedback).toBe(false);
  });

  it('the translation travels to the app only when it was asked for', async () => {
    const debugModel = new ScriptedLanguageModel('fake', [answerStep({ ...MODEL_ANSWER, praiseSpanishDebug: '¡Muy bien!', correctionSpanishDebug: null })]);
    const debugOutcome = await assessOpenAnswerWithSafetyRules([{ languageModel: debugModel, dailyRequestLimit: null }], { ...OPEN_REQUEST, includeSpanishDebug: true }, { usageStore: new InMemoryUsageStore() });
    expect(debugOutcome.feedback.spanishDebug).toEqual({ 'Sehr schön, du sagst klar, was du isst!': '¡Muy bien!' });
    expect(debugModel.receivedPrompts[0]?.systemInstruction).toContain(SPANISH_DEBUG_RULE);

    const normalModel = new ScriptedLanguageModel('fake', [answerStep(MODEL_ANSWER)]);
    const normalOutcome = await assessOpenAnswerWithSafetyRules([{ languageModel: normalModel, dailyRequestLimit: null }], OPEN_REQUEST, { usageStore: new InMemoryUsageStore() });
    expect(normalOutcome.feedback.spanishDebug).toBeUndefined();
    expect(normalModel.receivedPrompts[0]?.systemInstruction).not.toContain(SPANISH_DEBUG_RULE);
  });
});
