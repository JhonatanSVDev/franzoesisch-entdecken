import type { LearnerDifficultyMode } from './difficultyMode';
/**
 * "neutral" is only used by the friendly fallback when no language model could judge the answer:
 * the app then shows no result label.
 */
export type FeedbackResultType = 'perfekt' | 'fast' | 'nochmalZusammen' | 'neutral';

/** Result types a language model may return (it never returns "neutral"). */
export type ModelFeedbackResultType = Exclude<FeedbackResultType, 'neutral'>;

export interface OpenAnswerFeedbackRequest {
  characterQuestion: string;
  suggestedAnswer: string;
  learnerTranscript: string;
  /** Exercise-specific hint from the lesson file (e.g. "Any first name is correct."), optional. */
  noteForModel?: string;
  /** Lesson difficulty chosen by the learner (PRD v7 §3.3); absent = normal. */
  difficultyMode?: LearnerDifficultyMode;
}

/**
 * Learner-facing text is ALWAYS German (test 3: the model mixed in Spanish). A Spanish debug
 * translation is made by the app, never by the language model. isMeaningfulAnswer is null only in
 * the neutral fallback. exampleSuggestion: the French suggested answer offered as an idea when the
 * answer was not meaningful (the app shows it with its own fixed German sentence).
 */
export interface OpenAnswerFeedback {
  isMeaningfulAnswer: boolean | null;
  praiseGerman: string;
  correctionGerman: string | null;
  correctedSentence: string | null;
  resultType: FeedbackResultType;
  exampleSuggestion: string | null;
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
 * The finished prompt (open spoken answer or written text): providers only send it, so the same
 * chain, JSON schema and validation serve /assess-open and /assess-writing.
 */
export interface FeedbackPrompt {
  systemInstruction: string;
  userMessage: string;
}

/**
 * Any LLM provider (Workers AI, Claude, Gemini…) implements this. Validation, retries, timeouts,
 * daily caps and the friendly fallback live outside the provider (languageModelChain.ts).
 */
export interface FeedbackLanguageModel {
  readonly providerName: string;
  generateFeedback(feedbackPrompt: FeedbackPrompt): Promise<ProviderFeedbackResult>;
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
