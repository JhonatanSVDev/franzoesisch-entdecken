/**
 * Claude Haiku 5.5 through the Anthropic Messages API (official SDK). DISABLED by default: it only
 * runs when LANGUAGE_MODEL_CHAIN contains "claude" AND the optional ANTHROPIC_API_KEY secret exists.
 * Checked against the Claude API reference (2026-12-03): model id "claude-haiku-5-5",
 * POST https://api.anthropic.com/v1/messages, headers x-api-key + anthropic-version (set by the SDK),
 * JSON forced with output_config.format = json_schema, usage.input_tokens / usage.output_tokens.
 * Spend protections: max_tokens 300, thinking disabled (Haiku 5.5 thinks by default, which would eat
 * the 300 tokens), effort "low", transcript trimmed to 500 characters, daily cap in KV (providerUsage).
 */
import Anthropic from '@anthropic-ai/sdk';
import {
  isRetryableHttpStatus,
  LanguageModelError,
  type FeedbackLanguageModel,
  type OpenAnswerFeedbackRequest,
  type ProviderFeedbackResult,
} from './feedbackLanguageModel';
import { parseJsonFromModelText } from './modelJsonParsing';
import { buildOpenAnswerSystemInstruction, buildOpenAnswerUserMessage, OPEN_ANSWER_JSON_SCHEMA } from './openAnswerPrompt';

export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-5-5';
export const CLAUDE_MAXIMUM_OUTPUT_TOKENS = 300;
const CLAUDE_REQUEST_TIMEOUT_MILLISECONDS = 4000;

export class ClaudeFeedbackModel implements FeedbackLanguageModel {
  readonly providerName = 'claude';
  private readonly anthropicClient: Anthropic;

  constructor(
    anthropicApiKey: string,
    private readonly claudeModelName: string = DEFAULT_CLAUDE_MODEL,
  ) {
    // Retries are handled by the chain (exactly one retry on 429/503/529), never by the SDK.
    this.anthropicClient = new Anthropic({ apiKey: anthropicApiKey, maxRetries: 0, timeout: CLAUDE_REQUEST_TIMEOUT_MILLISECONDS });
  }

  async generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<ProviderFeedbackResult> {
    let claudeResponse: Anthropic.Message;
    try {
      claudeResponse = await this.anthropicClient.messages.create({
        model: this.claudeModelName,
        max_tokens: CLAUDE_MAXIMUM_OUTPUT_TOKENS,
        thinking: { type: 'disabled' },
        output_config: { effort: 'low', format: { type: 'json_schema', schema: OPEN_ANSWER_JSON_SCHEMA } },
        system: buildOpenAnswerSystemInstruction(feedbackRequest.feedbackLanguage),
        messages: [{ role: 'user', content: buildOpenAnswerUserMessage(feedbackRequest) }],
      });
    } catch (claudeError) {
      if (claudeError instanceof Anthropic.APIError) {
        throw new LanguageModelError(`Claude HTTP ${claudeError.status ?? '?'}: ${claudeError.message.slice(0, 300)}`, isRetryableHttpStatus(claudeError.status));
      }
      throw new LanguageModelError(`Claude: ${claudeError instanceof Error ? claudeError.message : String(claudeError)}`);
    }

    const tokenUsage = { inputTokens: claudeResponse.usage.input_tokens, outputTokens: claudeResponse.usage.output_tokens };
    if (claudeResponse.stop_reason === 'refusal') throw new LanguageModelError('Claude refused the request');
    if (claudeResponse.stop_reason === 'max_tokens') throw new LanguageModelError('Claude hit max_tokens (JSON incomplete)');
    const answerText = claudeResponse.content
      .map((contentBlock) => (contentBlock.type === 'text' ? contentBlock.text : ''))
      .join('');
    if (!answerText) throw new LanguageModelError('Claude returned no text');
    return { rawFeedback: parseJsonFromModelText(answerText), tokenUsage };
  }
}
