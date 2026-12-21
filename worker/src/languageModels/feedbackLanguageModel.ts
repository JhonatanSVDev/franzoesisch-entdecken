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
  /** Only while the app's test mode is on: the model also translates its German text into Spanish. */
  includeSpanishDebug?: boolean;
  /** «Lies deine Rede vor!»: she reads her own text aloud (see readAloudRules.ts). */
  readAloud?: { minimumSimilarity: number };
}

/**
 * Learner-facing text is ALWAYS German (test 3: the model mixed in Spanish). Fixed texts are translated
 * for the debug view by the app; the model's own text only when the app asks (includeSpanishDebug,
 * test mode on): spanishDebug then maps each German text to its Spanish translation and is never
 * shown to the learner. isMeaningfulAnswer is null only in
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
  /** Developer debug only (see above): German text → Spanish translation. Absent unless requested. */
  spanishDebug?: Record<string, string>;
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
  /** Structured-output schema; absent = OPEN_ANSWER_JSON_SCHEMA (without the Spanish debug fields). */
  jsonSchema?: FeedbackJsonSchema;
}

export type FeedbackJsonSchema = Record<string, unknown>;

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
