/**
 * Gemini API (generateContent). Docs checked 2026-12-02 (ai.google.dev → aistudio.google.com/docs):
 * POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 * Auth header: x-goog-api-key. Text lives in candidates[0].content.parts[].text.
 * The model name comes from the GEMINI_MODEL variable so it can change without a code change.
 */
import type { FeedbackLanguageModel, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';
import { buildOpenAnswerSystemInstruction, buildOpenAnswerUserMessage, OPEN_ANSWER_JSON_SCHEMA } from './openAnswerPrompt';

export class LanguageModelError extends Error {}

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const GEMINI_TIMEOUT_MILLISECONDS = 8000;

interface GeminiCandidatePart {
  text?: string;
  thought?: boolean;
}

export function extractGeminiResponseText(geminiResponseBody: unknown): string {
  const candidates = (geminiResponseBody as { candidates?: { content?: { parts?: GeminiCandidatePart[] } }[] })?.candidates;
  const responseParts = candidates?.[0]?.content?.parts ?? [];
  const answerText = responseParts
    .filter((responsePart) => !responsePart.thought && typeof responsePart.text === 'string')
    .map((responsePart) => responsePart.text)
    .join('');
  if (!answerText) throw new LanguageModelError('Gemini returned no text');
  return answerText;
}

/** Tolerates a ```json fence even though JSON mode should not produce one. */
export function parseJsonFromModelText(modelText: string): unknown {
  const textWithoutFence = modelText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(textWithoutFence);
  } catch {
    throw new LanguageModelError(`Model output is not JSON: ${modelText.slice(0, 200)}`);
  }
}

export class GeminiFeedbackModel implements FeedbackLanguageModel {
  readonly providerName = 'gemini';

  constructor(
    private readonly geminiApiKey: string,
    private readonly geminiModelName: string,
  ) {}

  async generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<unknown> {
    try {
      return await this.requestJsonFeedback(feedbackRequest, true);
    } catch (firstError) {
      // If the structured-output schema field is rejected (HTTP 400), retry once with plain JSON mode;
      // the prompt itself also describes the schema.
      if (firstError instanceof LanguageModelError && firstError.message.includes('HTTP 400')) {
        return this.requestJsonFeedback(feedbackRequest, false);
      }
      throw firstError;
    }
  }

  private async requestJsonFeedback(feedbackRequest: OpenAnswerFeedbackRequest, includeResponseSchema: boolean): Promise<unknown> {
    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      maxOutputTokens: 1024,
    };
    if (includeResponseSchema) generationConfig.responseJsonSchema = OPEN_ANSWER_JSON_SCHEMA;

    const geminiRequestBody = {
      systemInstruction: { parts: [{ text: buildOpenAnswerSystemInstruction(feedbackRequest.feedbackLanguage) }] },
      contents: [{ role: 'user', parts: [{ text: buildOpenAnswerUserMessage(feedbackRequest) }] }],
      generationConfig,
    };

    const geminiResponse = await fetch(`${GEMINI_API_BASE_URL}/${encodeURIComponent(this.geminiModelName)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.geminiApiKey },
      body: JSON.stringify(geminiRequestBody),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MILLISECONDS),
    });
    if (!geminiResponse.ok) {
      const geminiErrorText = (await geminiResponse.text()).slice(0, 500);
      throw new LanguageModelError(`Gemini HTTP ${geminiResponse.status}: ${geminiErrorText}`);
    }
    return parseJsonFromModelText(extractGeminiResponseText(await geminiResponse.json()));
  }
}
