import { LanguageModelError } from './feedbackLanguageModel';

/**
 * Parses the JSON a model wrote as text. Tolerates a ```json fence and leading/trailing chatter
 * around a single JSON object (small open models sometimes add a sentence).
 */
export function parseJsonFromModelText(modelText: string): unknown {
  const textWithoutFence = modelText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(textWithoutFence);
  } catch {
    const firstBrace = textWithoutFence.indexOf('{');
    const lastBrace = textWithoutFence.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(textWithoutFence.slice(firstBrace, lastBrace + 1));
      } catch {
        // fall through to the error below
      }
    }
    throw new LanguageModelError(`Model output is not JSON: ${modelText.slice(0, 200)}`);
  }
}
