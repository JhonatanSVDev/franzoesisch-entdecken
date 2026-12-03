export type FeedbackResultType = 'perfekt' | 'fast' | 'nochmalZusammen';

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
 * they contain Spanish text.
 */
export interface OpenAnswerFeedback {
  isMeaningfulAnswer: boolean;
  praiseGerman: string;
  correctionGerman: string | null;
  correctedSentence: string | null;
  resultType: FeedbackResultType;
}

/**
 * Any LLM provider (Gemini, Claude, OpenAI…) implements this. It returns the model's raw parsed
 * JSON; validation and the friendly fallback live outside the provider (validateOpenAnswerFeedback).
 */
export interface FeedbackLanguageModel {
  readonly providerName: string;
  generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<unknown>;
}
