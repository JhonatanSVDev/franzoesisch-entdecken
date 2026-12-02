export type FeedbackResultType = 'perfekt' | 'fast' | 'nochmalZusammen';

export interface OpenAnswerFeedbackRequest {
  characterQuestion: string;
  suggestedAnswer: string;
  learnerTranscript: string;
}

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
