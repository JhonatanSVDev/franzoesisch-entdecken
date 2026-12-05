import { describe, expect, it } from 'vitest';
import { parseLanguageModelChain } from '../src/languageModels/createLanguageModelChain';
import type { OpenAnswerFeedbackRequest } from '../src/languageModels/feedbackLanguageModel';
import { runLanguageModelChain } from '../src/languageModels/languageModelChain';
import { buildOpenAnswerPrompt } from '../src/languageModels/openAnswerPrompt';
import { readProviderDailyUsage, recordProviderCall, todayAsIsoDate } from '../src/languageModels/providerUsage';
import { answerStep, failStep, hangStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

const feedbackRequest: OpenAnswerFeedbackRequest = {
  characterQuestion: 'Claire : Qu\'est-ce que tu manges ce soir ?',
  suggestedAnswer: 'Ce soir, je mange du riz avec un œuf.',
  learnerTranscript: 'des pâtes',
};
const feedbackPrompt = buildOpenAnswerPrompt(feedbackRequest);

const goodFeedback = {
  isMeaningfulAnswer: true,
  praiseGerman: 'Super, „des pâtes" passt genau!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'perfekt',
};

const fastOptions = (usageStore = new InMemoryUsageStore()) => ({ usageStore, timeoutMilliseconds: 50, retryDelayMilliseconds: 1 });

describe('runLanguageModelChain', () => {
  it('uses the first provider when it answers valid JSON', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [answerStep(goodFeedback)]);
    const claude = new ScriptedLanguageModel('claude', [answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: workersAi, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 100 }],
      feedbackPrompt,
      fastOptions(),
    );
    expect(chainOutcome.languageModelProvider).toBe('workersAi');
    expect(chainOutcome.usedFallbackFeedback).toBe(false);
    expect(claude.callCount).toBe(0);
  });

  it('falls through to the next provider when the first one fails (e.g. free allocation used up)', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [failStep('Workers AI: 4006 daily free allocation used up')]);
    const claude = new ScriptedLanguageModel('claude', [answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: workersAi, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 100 }],
      feedbackPrompt,
      fastOptions(),
    );
    expect(chainOutcome.languageModelProvider).toBe('claude');
    expect(chainOutcome.providerFailures).toEqual([expect.objectContaining({ provider: 'workersAi', attempts: 1 })]);
    expect(workersAi.callCount).toBe(1); // not retried
  });

  it('retries exactly once on a retryable error (429/503)', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [failStep('HTTP 503', true), answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain([{ languageModel: workersAi, dailyRequestLimit: null }], feedbackPrompt, fastOptions());
    expect(workersAi.callCount).toBe(2);
    expect(chainOutcome.languageModelProvider).toBe('workersAi');
  });

  it('does not retry a second time', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [failStep('HTTP 429', true), failStep('HTTP 429', true), answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain([{ languageModel: workersAi, dailyRequestLimit: null }], feedbackPrompt, fastOptions());
    expect(workersAi.callCount).toBe(2);
    expect(chainOutcome.usedFallbackFeedback).toBe(true);
  });

  it('moves on after a timeout without retrying', async () => {
    const slowProvider = new ScriptedLanguageModel('workersAi', [hangStep()]);
    const claude = new ScriptedLanguageModel('claude', [answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: slowProvider, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 100 }],
      feedbackPrompt,
      fastOptions(),
    );
    expect(chainOutcome.providerFailures[0]?.reason).toMatch(/timeout/);
    expect(chainOutcome.languageModelProvider).toBe('claude');
  });

  it('treats invalid JSON as a failure and tries the next provider', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [answerStep({ resultType: 'perfekt' })]);
    const claude = new ScriptedLanguageModel('claude', [answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: workersAi, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 100 }],
      feedbackPrompt,
      fastOptions(),
    );
    expect(chainOutcome.providerFailures[0]?.reason).toMatch(/invalid JSON/);
    expect(chainOutcome.languageModelProvider).toBe('claude');
  });

  it('returns the neutral fallback when every provider fails', async () => {
    const workersAi = new ScriptedLanguageModel('workersAi', [failStep('boom')]);
    const claude = new ScriptedLanguageModel('claude', [failStep('HTTP 401')]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: workersAi, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 100 }],
      feedbackPrompt,
      fastOptions(),
    );
    expect(chainOutcome.usedFallbackFeedback).toBe(true);
    expect(chainOutcome.languageModelProvider).toBeNull();
    expect(chainOutcome.feedback).toMatchObject({ resultType: 'neutral', isMeaningfulAnswer: null });
    expect(chainOutcome.providerFailures.map((providerFailure) => providerFailure.provider)).toEqual(['workersAi', 'claude']);
  });

  it('returns the neutral fallback when the chain is empty (no provider configured)', async () => {
    const chainOutcome = await runLanguageModelChain([], feedbackPrompt, fastOptions());
    expect(chainOutcome.feedback.resultType).toBe('neutral');
  });

  it('skips Claude once its own daily cap is reached and never calls it', async () => {
    const usageStore = new InMemoryUsageStore();
    for (let callIndex = 0; callIndex < 3; callIndex++) {
      await recordProviderCall(usageStore, 'claude', { succeeded: true, tokenUsage: null });
    }
    const workersAi = new ScriptedLanguageModel('workersAi', [failStep('down')]);
    const claude = new ScriptedLanguageModel('claude', [answerStep(goodFeedback)]);
    const chainOutcome = await runLanguageModelChain(
      [{ languageModel: workersAi, dailyRequestLimit: null }, { languageModel: claude, dailyRequestLimit: 3 }],
      feedbackPrompt,
      fastOptions(usageStore),
    );
    expect(claude.callCount).toBe(0);
    expect(chainOutcome.providerFailures[1]?.reason).toMatch(/daily limit 3 reached/);
    expect(chainOutcome.usedFallbackFeedback).toBe(true);
  });

  it('logs requests and input/output tokens per provider and day', async () => {
    const usageStore = new InMemoryUsageStore();
    const workersAi = new ScriptedLanguageModel('workersAi', [answerStep(goodFeedback)]);
    await runLanguageModelChain([{ languageModel: workersAi, dailyRequestLimit: null }], feedbackPrompt, fastOptions(usageStore));
    expect(await readProviderDailyUsage(usageStore, 'workersAi', todayAsIsoDate())).toEqual({
      requests: 1,
      failures: 0,
      inputTokens: 120,
      outputTokens: 40,
    });
  });
});

describe('parseLanguageModelChain', () => {
  it('defaults to Workers AI only (Claude disabled by default)', () => {
    expect(parseLanguageModelChain(undefined)).toEqual(['workersAi']);
    expect(parseLanguageModelChain('')).toEqual(['workersAi']);
  });

  it('reads the configured order and ignores unknown names and duplicates', () => {
    expect(parseLanguageModelChain(' workersAi , claude, openai, claude ')).toEqual(['workersAi', 'claude']);
  });
});
