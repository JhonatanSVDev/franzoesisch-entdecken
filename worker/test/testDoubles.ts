import {
  LanguageModelError,
  type FeedbackLanguageModel,
  type OpenAnswerFeedbackRequest,
  type ProviderFeedbackResult,
} from '../src/languageModels/feedbackLanguageModel';
import type { UsageKeyValueStore } from '../src/languageModels/providerUsage';

export class InMemoryUsageStore implements UsageKeyValueStore {
  readonly storedValues = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.storedValues.get(key) ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.storedValues.set(key, value);
  }
}

type ScriptedStep = { kind: 'answer'; rawFeedback: unknown } | { kind: 'fail'; error: Error } | { kind: 'hang' };

/** A fake provider that plays a script of answers/failures, one step per call, and records requests. */
export class ScriptedLanguageModel implements FeedbackLanguageModel {
  readonly receivedRequests: OpenAnswerFeedbackRequest[] = [];

  constructor(
    readonly providerName: string,
    private readonly scriptedSteps: ScriptedStep[],
  ) {}

  async generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<ProviderFeedbackResult> {
    this.receivedRequests.push(feedbackRequest);
    const nextStep = this.scriptedSteps.shift() ?? { kind: 'fail', error: new LanguageModelError('script exhausted') };
    if (nextStep.kind === 'fail') throw nextStep.error;
    if (nextStep.kind === 'hang') return new Promise<never>(() => undefined);
    return { rawFeedback: nextStep.rawFeedback, tokenUsage: { inputTokens: 120, outputTokens: 40 } };
  }

  get callCount(): number {
    return this.receivedRequests.length;
  }
}

export const answerStep = (rawFeedback: unknown): ScriptedStep => ({ kind: 'answer', rawFeedback });
export const failStep = (message: string, isRetryable = false): ScriptedStep => ({ kind: 'fail', error: new LanguageModelError(message, isRetryable) });
export const hangStep = (): ScriptedStep => ({ kind: 'hang' });
