import type { WorkerEnvironment } from '../workerEnvironment';
import type { FeedbackLanguageModel } from './feedbackLanguageModel';
import { GeminiFeedbackModel } from './geminiFeedbackModel';

/**
 * Single place that picks the provider. To add Claude or OpenAI: write a class implementing
 * FeedbackLanguageModel, add its secret to WorkerEnvironment and choose it here (e.g. via a
 * FEEDBACK_MODEL_PROVIDER variable).
 */
export function createFeedbackLanguageModel(environment: WorkerEnvironment): FeedbackLanguageModel {
  return new GeminiFeedbackModel(environment.GEMINI_API_KEY, environment.GEMINI_MODEL || 'gemini-3.5-flash-lite');
}
