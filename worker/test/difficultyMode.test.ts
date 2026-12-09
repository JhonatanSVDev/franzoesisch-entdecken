import { describe, expect, it } from 'vitest';
import { describeDifficultyForModel, parseDifficultyMode } from '../src/languageModels/difficultyMode';
import { buildOpenAnswerUserMessage } from '../src/languageModels/openAnswerPrompt';
import { applyOpenAnswerSafetyRules } from '../src/languageModels/openAnswerSafetyRules';
import { parseWritingRequest } from '../src/languageModels/parseWritingRequest';
import { buildWritingUserMessage } from '../src/languageModels/writingPrompt';

const openRequest = {
  characterQuestion: 'Claire : Tu préfères le fromage ou le vin ?',
  suggestedAnswer: 'Je préfère le fromage parce que j’adore ça.',
  learnerTranscript: 'le fromage',
};

describe('difficultyMode field', () => {
  it('accepts the three modes and treats absent or empty as normal', () => {
    expect(parseDifficultyMode('relaxed')).toBe('relaxed');
    expect(parseDifficultyMode('normal')).toBe('normal');
    expect(parseDifficultyMode('challenging')).toBe('challenging');
    expect(parseDifficultyMode(undefined)).toBeUndefined();
    expect(parseDifficultyMode('')).toBeUndefined();
  });

  it('rejects unknown values', () => {
    expect(() => parseDifficultyMode('hard')).toThrow(/difficultyMode/);
    expect(() => parseDifficultyMode(3)).toThrow(/difficultyMode/);
  });

  it('is part of the /assess-writing body', () => {
    expect(parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: [], learnerText: 'Oui', difficultyMode: 'challenging' }).difficultyMode).toBe('challenging');
    expect(parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: [], learnerText: 'Oui' })).not.toHaveProperty('difficultyMode');
    expect(() => parseWritingRequest({ taskGerman: 'Antworte.', modelAnswers: [], learnerText: 'Oui', difficultyMode: 'extrem' })).toThrow(/difficultyMode/);
  });
});

describe('difficulty in the prompts', () => {
  it('adds nothing for normal, a lenient line for relaxed and a longer-answer line for challenging', () => {
    expect(describeDifficultyForModel(undefined)).toBeNull();
    expect(describeDifficultyForModel('normal')).toBeNull();
    expect(describeDifficultyForModel('relaxed')).toMatch(/RELAXED/);
    expect(describeDifficultyForModel('challenging')).toMatch(/parce que/);
  });

  it('reaches the open-answer and writing user messages', () => {
    expect(buildOpenAnswerUserMessage(openRequest)).not.toMatch(/Difficulty mode/);
    expect(buildOpenAnswerUserMessage({ ...openRequest, difficultyMode: 'challenging' })).toMatch(/CHALLENGING/);
    expect(buildWritingUserMessage({ taskGerman: 'Antworte.', modelAnswers: [], learnerText: 'Oui', difficultyMode: 'relaxed' })).toMatch(/RELAXED/);
  });
});

describe('longer-sentence hints', () => {
  const longerSentenceFeedback = {
    isMeaningfulAnswer: true,
    praiseGerman: 'Gut, „le fromage" passt!',
    correctionGerman: 'Sag es in einem ganzen Satz mit „parce que".',
    correctedSentence: 'Je préfère le fromage parce que j’adore ça.',
    resultType: 'fast' as const,
    exampleSuggestion: null,
  };

  it('are dropped in normal mode but kept in challenging mode', () => {
    expect(applyOpenAnswerSafetyRules(longerSentenceFeedback, openRequest).resultType).toBe('perfekt');
    expect(applyOpenAnswerSafetyRules(longerSentenceFeedback, { ...openRequest, difficultyMode: 'challenging' }).resultType).toBe('fast');
  });
});
