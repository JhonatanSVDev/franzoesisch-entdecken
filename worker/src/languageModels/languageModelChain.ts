/**
 * Runs the providers in order until one returns valid feedback.
 * - ~4 s timeout per provider attempt;
 * - exactly one retry on the SAME provider for HTTP 429/503/529 (isRetryable), never for timeouts;
 * - invalid JSON → next provider (no retry);
 * - a provider with a daily cap that is reached is skipped (Claude: CLAUDE_DAILY_REQUEST_LIMIT);
 * - if every provider fails → neutral fallback feedback (praise without judging content).
 */
import {
  LanguageModelError,
  type FeedbackLanguageModel,
  type OpenAnswerFeedback,
  type OpenAnswerFeedbackRequest,
  type ProviderFeedbackResult,
  type TokenUsage,
} from './feedbackLanguageModel';
import { hasProviderReachedDailyLimit, recordProviderCall, type UsageKeyValueStore } from './providerUsage';
import { NEUTRAL_FALLBACK_FEEDBACK, validateOpenAnswerFeedback } from './validateOpenAnswerFeedback';

export interface LanguageModelChainLink {
  languageModel: FeedbackLanguageModel;
  /** null = no own cap (the Worker-wide DAILY_REQUEST_LIMIT still applies). */
  dailyRequestLimit: number | null;
}

export interface ProviderFailure {
  provider: string;
  reason: string;
  attempts: number;
  milliseconds: number;
}

export interface LanguageModelChainOutcome {
  feedback: OpenAnswerFeedback;
  /** Provider whose feedback was used; null when the neutral fallback was used. */
  languageModelProvider: string | null;
  languageModelMs: number;
  providerFailures: ProviderFailure[];
  usedFallbackFeedback: boolean;
  /** Tokens of every model call in this chain run (failed attempts included), for cost estimates. */
  totalTokenUsage: TokenUsage;
}

export interface LanguageModelChainOptions {
  usageStore: UsageKeyValueStore;
  timeoutMilliseconds?: number;
  retryDelayMilliseconds?: number;
}

export const DEFAULT_PROVIDER_TIMEOUT_MILLISECONDS = 4000;
const DEFAULT_RETRY_DELAY_MILLISECONDS = 400;

function waitFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function withTimeout<ResultType>(pendingWork: Promise<ResultType>, timeoutMilliseconds: number, providerName: string): Promise<ResultType> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new LanguageModelError(`${providerName}: timeout after ${timeoutMilliseconds} ms`)), timeoutMilliseconds);
  });
  try {
    return await Promise.race([pendingWork, timeoutPromise]);
  } finally {
    clearTimeout(timeoutHandle);
  }
}

function describeError(caughtError: unknown): string {
  return caughtError instanceof Error ? caughtError.message : String(caughtError);
}

export async function runLanguageModelChain(
  chainLinks: readonly LanguageModelChainLink[],
  feedbackRequest: OpenAnswerFeedbackRequest,
  chainOptions: LanguageModelChainOptions,
): Promise<LanguageModelChainOutcome> {
  const timeoutMilliseconds = chainOptions.timeoutMilliseconds ?? DEFAULT_PROVIDER_TIMEOUT_MILLISECONDS;
  const retryDelayMilliseconds = chainOptions.retryDelayMilliseconds ?? DEFAULT_RETRY_DELAY_MILLISECONDS;
  const chainStartTime = Date.now();
  const providerFailures: ProviderFailure[] = [];
  const totalTokenUsage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

  for (const { languageModel, dailyRequestLimit } of chainLinks) {
    const providerName = languageModel.providerName;
    const providerStartTime = Date.now();

    if (dailyRequestLimit !== null && (await hasProviderReachedDailyLimit(chainOptions.usageStore, providerName, dailyRequestLimit))) {
      providerFailures.push({ provider: providerName, reason: `daily limit ${dailyRequestLimit} reached`, attempts: 0, milliseconds: 0 });
      continue;
    }

    let attemptCount = 0;
    let lastProblem = '';
    while (attemptCount < 2) {
      attemptCount += 1;
      let providerResult: ProviderFeedbackResult;
      try {
        providerResult = await withTimeout(languageModel.generateOpenAnswerFeedback(feedbackRequest), timeoutMilliseconds, providerName);
      } catch (providerError) {
        lastProblem = describeError(providerError);
        await recordProviderCall(chainOptions.usageStore, providerName, { succeeded: false, tokenUsage: null });
        const shouldRetry = providerError instanceof LanguageModelError && providerError.isRetryable && attemptCount === 1;
        if (shouldRetry) {
          await waitFor(retryDelayMilliseconds);
          continue;
        }
        break;
      }

      totalTokenUsage.inputTokens += providerResult.tokenUsage?.inputTokens ?? 0;
      totalTokenUsage.outputTokens += providerResult.tokenUsage?.outputTokens ?? 0;
      const validationResult = validateOpenAnswerFeedback(providerResult.rawFeedback);
      await recordProviderCall(chainOptions.usageStore, providerName, { succeeded: validationResult.isValid, tokenUsage: providerResult.tokenUsage });
      if (validationResult.isValid) {
        return {
          feedback: validationResult.feedback,
          languageModelProvider: providerName,
          languageModelMs: Date.now() - chainStartTime,
          providerFailures,
          usedFallbackFeedback: false,
          totalTokenUsage,
        };
      }
      lastProblem = `invalid JSON: ${validationResult.validationProblem}`;
      // Broken JSON is not retried; mixed languages are retried once on the same provider.
      if (validationResult.isRetryable && attemptCount === 1) continue;
      break;
    }
    providerFailures.push({ provider: providerName, reason: lastProblem, attempts: attemptCount, milliseconds: Date.now() - providerStartTime });
  }

  return {
    feedback: NEUTRAL_FALLBACK_FEEDBACK,
    languageModelProvider: null,
    languageModelMs: Date.now() - chainStartTime,
    providerFailures,
    usedFallbackFeedback: true,
    totalTokenUsage,
  };
}
