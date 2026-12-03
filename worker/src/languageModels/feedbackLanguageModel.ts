/**
 * "neutral" is only used by the friendly fallback when no language model could judge the answer:
 * the app then shows no result label.
 */
export type FeedbackResultType = 'perfekt' | 'fast' | 'nochmalZusammen' | 'neutral';

/** Result types a language model may return (it never returns "neutral"). */
export type ModelFeedbackResultType = Exclude<FeedbackResultType, 'neutral'>;

/** Language of the learner-facing feedback: German in the product, Spanish only for testing. */
export type FeedbackLanguage = 'de' | 'es';

export function parseFeedbackLanguage(requestedLanguage: string | undefined): FeedbackLanguage {
  return requestedLanguage === 'es' ? 'es' : 'de';
}

export interface OpenAnswerFeedbackRequest {
  characterQuestion: string;
  suggestedAnswer: string;
  learnerTranscript: string;
  feedbackLanguage: FeedbackLanguage;
}

/**
 * Field names keep the "German" suffix from the spec; with feedbackLanguage "es" (testing only)
 * they contain Spanish text. isMeaningfulAnswer is null only in the neutral fallback.
 */
export interface OpenAnswerFeedback {
  isMeaningfulAnswer: boolean | null;
  praiseGerman: string;
  correctionGerman: string | null;
  correctedSentence: string | null;
  resultType: FeedbackResultType;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

/** What a provider hands back: the model's parsed JSON (still unvalidated) and token usage if known. */
export interface ProviderFeedbackResult {
  rawFeedback: unknown;
  tokenUsage: TokenUsage | null;
}

/**
 * Any LLM provider (Workers AI, Claude, Gemini…) implements this. Validation, retries, timeouts,
 * daily caps and the friendly fallback live outside the provider (languageModelChain.ts).
 */
export interface FeedbackLanguageModel {
  readonly providerName: string;
  generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<ProviderFeedbackResult>;
}

/**
 * Thrown by providers. isRetryable marks the cases worth one more try on the SAME provider
 * (HTTP 429 / 503 / 529 overload); everything else goes straight to the next provider.
 */
export class LanguageModelError extends Error {
  constructor(
    message: string,
    readonly isRetryable = false,
  ) {
    super(message);
  }
}

export function isRetryableHttpStatus(httpStatus: number | undefined): boolean {
  return httpStatus === 429 || httpStatus === 503 || httpStatus === 529;
}
