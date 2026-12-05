import { describe, expect, it } from 'vitest';
import { findNonGermanText } from '../src/languageModels/germanLanguageCheck';
import { runLanguageModelChain } from '../src/languageModels/languageModelChain';
import { buildOpenAnswerPrompt } from '../src/languageModels/openAnswerPrompt';
import { NEUTRAL_FALLBACK_FEEDBACK, validateOpenAnswerFeedback } from '../src/languageModels/validateOpenAnswerFeedback';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

const mixedLanguagePraise = 'Gut, dass du über das Abendessen sprichst. Responde con tus propias palabras, por ejemplo: «Ce soir, je mange du riz avec un œuf.»';

function feedbackWithPraise(praiseGerman: string) {
  return { isMeaningfulAnswer: true, praiseGerman, correctionGerman: null, correctedSentence: null, resultType: 'perfekt' };
}

describe('findNonGermanText', () => {
  it('finds the Spanish sentence from test 3', () => {
    expect(findNonGermanText([mixedLanguagePraise])).not.toBeNull();
  });

  it('finds Spanish-only characters', () => {
    expect(findNonGermanText(['¡Muy bien!'])).not.toBeNull();
  });

  it('accepts German with quoted French', () => {
    expect(findNonGermanText(['Super, „je mange du riz avec un œuf" ist ein ganzer Satz!'])).toBeNull();
    expect(findNonGermanText(['Nach „qu\'est-ce que" kommt die Frage.', 'Sag «je vais» statt «elle va».'])).toBeNull();
  });

  it('accepts ordinary German sentences', () => {
    expect(findNonGermanText(['Was ist los? Du hast das toll gemacht, weiter so!'])).toBeNull();
  });
});

describe('language validation in the chain', () => {
  it('rejects mixed-language feedback as retryable', () => {
    const validationResult = validateOpenAnswerFeedback(feedbackWithPraise(mixedLanguagePraise));
    expect(validationResult).toMatchObject({ isValid: false, isRetryable: true });
  });

  it('retries the same provider once and uses the German answer', async () => {
    const provider = new ScriptedLanguageModel('workersAi', [answerStep(feedbackWithPraise(mixedLanguagePraise)), answerStep(feedbackWithPraise('Sehr schön gesagt!'))]);
    const outcome = await runLanguageModelChain([{ languageModel: provider, dailyRequestLimit: null }], buildOpenAnswerPrompt({
      characterQuestion: 'Claire : Qu\'est-ce que tu manges ce soir ?',
      suggestedAnswer: 'Ce soir, je mange du riz avec un œuf.',
      learnerTranscript: 'des pâtes',
    }), { usageStore: new InMemoryUsageStore() });
    expect(provider.receivedPrompts).toHaveLength(2);
    expect(outcome.feedback.praiseGerman).toBe('Sehr schön gesagt!');
  });

  it('falls back to the neutral German praise after the second mixed answer', async () => {
    const provider = new ScriptedLanguageModel('workersAi', [answerStep(feedbackWithPraise(mixedLanguagePraise)), answerStep(feedbackWithPraise(mixedLanguagePraise))]);
    const outcome = await runLanguageModelChain([{ languageModel: provider, dailyRequestLimit: null }], buildOpenAnswerPrompt({
      characterQuestion: 'Claire : Qu\'est-ce que tu manges ce soir ?',
      suggestedAnswer: 'Ce soir, je mange du riz avec un œuf.',
      learnerTranscript: 'des pâtes',
    }), { usageStore: new InMemoryUsageStore() });
    expect(provider.receivedPrompts).toHaveLength(2);
    expect(outcome.feedback).toEqual(NEUTRAL_FALLBACK_FEEDBACK);
    expect(outcome.providerFailures[0]?.reason).toMatch(/not German/);
  });
});
