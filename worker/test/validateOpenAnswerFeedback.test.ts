import { describe, expect, it } from 'vitest';
import { validateOpenAnswerFeedback } from '../src/languageModel/validateOpenAnswerFeedback';
import { parseJsonFromModelText, extractGeminiResponseText } from '../src/languageModel/geminiFeedbackModel';

const validPerfectFeedback = {
  isMeaningfulAnswer: true,
  praiseGerman: 'Toll, „des pâtes" passt super zur Frage!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'perfekt',
};

describe('validateOpenAnswerFeedback', () => {
  it('accepts a valid perfect answer unchanged', () => {
    const validationResult = validateOpenAnswerFeedback(validPerfectFeedback);
    expect(validationResult).toEqual({ isValid: true, feedback: validPerfectFeedback });
  });

  it('accepts a valid answer with one correction', () => {
    const feedbackWithCorrection = {
      isMeaningfulAnswer: true,
      praiseGerman: 'Schön, du hast „ce soir" richtig benutzt.',
      correctionGerman: 'Nach „je" sagt man „mange", nicht „manger".',
      correctedSentence: 'Ce soir, je mange des pâtes.',
      resultType: 'fast',
    };
    const validationResult = validateOpenAnswerFeedback(feedbackWithCorrection);
    expect(validationResult.isValid && validationResult.feedback.resultType).toBe('fast');
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'perfekt'],
    ['missing praise', { ...validPerfectFeedback, praiseGerman: '' }],
    ['non-boolean meaningful flag', { ...validPerfectFeedback, isMeaningfulAnswer: 'yes' }],
    ['unknown result type', { ...validPerfectFeedback, resultType: 'super' }],
    ['numeric correction', { ...validPerfectFeedback, correctionGerman: 3 }],
    ['the word falsch', { ...validPerfectFeedback, praiseGerman: 'Das war leider falsch.' }],
  ])('rejects %s', (_caseName, invalidFeedback) => {
    expect(validateOpenAnswerFeedback(invalidFeedback).isValid).toBe(false);
  });

  it('turns "perfekt" with a correction into "fast"', () => {
    const validationResult = validateOpenAnswerFeedback({
      ...validPerfectFeedback,
      correctionGerman: 'Man sagt „du riz".',
      correctedSentence: 'Je mange du riz.',
    });
    expect(validationResult.isValid && validationResult.feedback.resultType).toBe('fast');
  });

  it('turns "fast" without any correction into "perfekt"', () => {
    const validationResult = validateOpenAnswerFeedback({ ...validPerfectFeedback, resultType: 'fast' });
    expect(validationResult.isValid && validationResult.feedback.resultType).toBe('perfekt');
  });

  it('forces "nochmalZusammen" and drops corrections when the answer is not meaningful', () => {
    const validationResult = validateOpenAnswerFeedback({
      ...validPerfectFeedback,
      isMeaningfulAnswer: false,
      correctionGerman: 'Irgendwas',
      resultType: 'perfekt',
    });
    expect(validationResult.isValid && validationResult.feedback).toMatchObject({
      resultType: 'nochmalZusammen',
      correctionGerman: null,
      correctedSentence: null,
    });
  });

  it('treats empty correction strings as null', () => {
    const validationResult = validateOpenAnswerFeedback({ ...validPerfectFeedback, correctionGerman: '  ', correctedSentence: '' });
    expect(validationResult.isValid && validationResult.feedback.correctionGerman).toBeNull();
  });
});

describe('Gemini response parsing', () => {
  it('extracts the text and skips thought parts', () => {
    const geminiResponseBody = {
      candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"a":1}' }] } }],
    };
    expect(extractGeminiResponseText(geminiResponseBody)).toBe('{"a":1}');
  });

  it('parses JSON even inside a code fence', () => {
    expect(parseJsonFromModelText('```json\n{"resultType":"fast"}\n```')).toEqual({ resultType: 'fast' });
  });

  it('throws on non-JSON text', () => {
    expect(() => parseJsonFromModelText('Bravo !')).toThrow();
  });
});
