/**
 * Gemini API (generateContent) — optional provider, NOT in the default chain (its free tier gave
 * 402/503 in tests 1–2 and uses data to improve Google products). Enable with
 * LANGUAGE_MODEL_CHAIN="workersAi,gemini".
 * POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 * Auth header: x-goog-api-key. Text lives in candidates[0].content.parts[].text.
 */
import {
  isRetryableHttpStatus,
  LanguageModelError,
  type FeedbackLanguageModel,
  type OpenAnswerFeedbackRequest,
  type ProviderFeedbackResult,
} from './feedbackLanguageModel';
import { parseJsonFromModelText } from './modelJsonParsing';
import { buildOpenAnswerSystemInstruction, buildOpenAnswerUserMessage, OPEN_ANSWER_JSON_SCHEMA } from './openAnswerPrompt';

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAXIMUM_OUTPUT_TOKENS = 300;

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

export class GeminiFeedbackModel implements FeedbackLanguageModel {
  readonly providerName = 'gemini';

  constructor(
    private readonly geminiApiKey: string,
    private readonly geminiModelName: string,
  ) {}

  async generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<ProviderFeedbackResult> {
    const geminiRequestBody = {
      systemInstruction: { parts: [{ text: buildOpenAnswerSystemInstruction(feedbackRequest.feedbackLanguage) }] },
      contents: [{ role: 'user', parts: [{ text: buildOpenAnswerUserMessage(feedbackRequest) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: OPEN_ANSWER_JSON_SCHEMA,
        maxOutputTokens: MAXIMUM_OUTPUT_TOKENS,
      },
    };
    const geminiResponse = await fetch(`${GEMINI_API_BASE_URL}/${encodeURIComponent(this.geminiModelName)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.geminiApiKey },
      body: JSON.stringify(geminiRequestBody),
    });
    if (!geminiResponse.ok) {
      const geminiErrorText = (await geminiResponse.text()).slice(0, 300);
      throw new LanguageModelError(`Gemini HTTP ${geminiResponse.status}: ${geminiErrorText}`, isRetryableHttpStatus(geminiResponse.status));
    }
    const geminiResponseBody = (await geminiResponse.json()) as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
    return {
      rawFeedback: parseJsonFromModelText(extractGeminiResponseText(geminiResponseBody)),
      tokenUsage: geminiResponseBody.usageMetadata
        ? {
            inputTokens: geminiResponseBody.usageMetadata.promptTokenCount ?? 0,
            outputTokens: geminiResponseBody.usageMetadata.candidatesTokenCount ?? 0,
          }
        : null,
    };
  }
}
