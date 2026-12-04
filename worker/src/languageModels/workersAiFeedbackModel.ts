/**
 * Cloudflare Workers AI through the `AI` binding (env.AI.run). Primary provider: free daily
 * allocation (10,000 neurons/day). On the Workers FREE plan, once the allocation is used up the
 * call fails (error 4006) and the chain moves on to the next provider — nothing is billed.
 * The model comes from WORKERS_AI_MODEL (default @cf/meta/llama-3.3-70b-instruct-fp8-fast, 9/9 in the prompt evaluation).
 */
import {
  isRetryableHttpStatus,
  LanguageModelError,
  type FeedbackLanguageModel,
  type OpenAnswerFeedbackRequest,
  type ProviderFeedbackResult,
  type TokenUsage,
} from './feedbackLanguageModel';
import { parseJsonFromModelText } from './modelJsonParsing';
import { buildOpenAnswerSystemInstruction, buildOpenAnswerUserMessage, OPEN_ANSWER_JSON_SCHEMA } from './openAnswerPrompt';

export const DEFAULT_WORKERS_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const MAXIMUM_OUTPUT_TOKENS = 300;
/** Reasoning models (gpt-oss, qwen3.x) spend tokens on hidden reasoning first; 300 would leave no JSON. */
const REASONING_MODEL_OUTPUT_TOKENS = 1500;

export function outputTokenBudgetForModel(workersAiModelName: string): number {
  return /gpt-oss|qwen3\.|deepseek-r1|qwq/i.test(workersAiModelName) ? REASONING_MODEL_OUTPUT_TOKENS : MAXIMUM_OUTPUT_TOKENS;
}

/** The binding's run() typed loosely, because the model name is configuration, not a literal. */
export interface WorkersAiRunner {
  run(modelName: string, modelInput: Record<string, unknown>): Promise<unknown>;
}

function readTokenUsage(usage: unknown): TokenUsage | null {
  if (typeof usage !== 'object' || usage === null) return null;
  const usageFields = usage as { prompt_tokens?: unknown; completion_tokens?: unknown };
  return {
    inputTokens: typeof usageFields.prompt_tokens === 'number' ? usageFields.prompt_tokens : 0,
    outputTokens: typeof usageFields.completion_tokens === 'number' ? usageFields.completion_tokens : 0,
  };
}

/**
 * Workers AI text models answer either `{ response: string | object, usage }` (classic shape) or an
 * OpenAI-like `{ choices: [{ message: { content } }], usage }`. Both are accepted.
 */
export function readWorkersAiOutput(workersAiOutput: unknown): ProviderFeedbackResult {
  if (typeof workersAiOutput !== 'object' || workersAiOutput === null) {
    throw new LanguageModelError('Workers AI returned no object');
  }
  const outputFields = workersAiOutput as { response?: unknown; choices?: { message?: { content?: unknown } }[]; usage?: unknown };
  const tokenUsage = readTokenUsage(outputFields.usage);
  if (typeof outputFields.response === 'object' && outputFields.response !== null) {
    return { rawFeedback: outputFields.response, tokenUsage };
  }
  if (typeof outputFields.response === 'string') {
    return { rawFeedback: parseJsonFromModelText(outputFields.response), tokenUsage };
  }
  const choiceContent = outputFields.choices?.[0]?.message?.content;
  if (typeof choiceContent === 'string') return { rawFeedback: parseJsonFromModelText(choiceContent), tokenUsage };
  throw new LanguageModelError('Workers AI returned no text');
}

/** Workers AI errors carry codes in the message, e.g. "4006: you have used up your daily free allocation". */
function describeWorkersAiError(caughtError: unknown): LanguageModelError {
  const errorMessage = caughtError instanceof Error ? caughtError.message : String(caughtError);
  const httpStatusMatch = /\b(429|503)\b/.exec(errorMessage);
  const isCapacityProblem = /capacity|temporarily|overloaded|rate limit/i.test(errorMessage);
  const isFreeAllocationUsedUp = /4006|daily free allocation|neurons/i.test(errorMessage);
  return new LanguageModelError(
    `Workers AI: ${errorMessage.slice(0, 300)}`,
    !isFreeAllocationUsedUp && (isRetryableHttpStatus(Number(httpStatusMatch?.[1])) || isCapacityProblem),
  );
}

export class WorkersAiFeedbackModel implements FeedbackLanguageModel {
  readonly providerName = 'workersAi';

  constructor(
    private readonly workersAiRunner: WorkersAiRunner,
    readonly workersAiModelName: string,
  ) {}

  async generateOpenAnswerFeedback(feedbackRequest: OpenAnswerFeedbackRequest): Promise<ProviderFeedbackResult> {
    const modelInput = {
      messages: [
        { role: 'system', content: buildOpenAnswerSystemInstruction() },
        { role: 'user', content: buildOpenAnswerUserMessage(feedbackRequest) },
      ],
      max_tokens: outputTokenBudgetForModel(this.workersAiModelName),
      temperature: 0.2,
      response_format: { type: 'json_schema', json_schema: OPEN_ANSWER_JSON_SCHEMA },
    };
    let workersAiOutput: unknown;
    try {
      workersAiOutput = await this.workersAiRunner.run(this.workersAiModelName, modelInput);
    } catch (firstError) {
      // Some models reject response_format; the prompt also describes the JSON, so retry without it.
      const firstMessage = firstError instanceof Error ? firstError.message : String(firstError);
      if (!/response_format|json_schema|schema/i.test(firstMessage)) throw describeWorkersAiError(firstError);
      const { response_format: _ignoredFormat, ...inputWithoutFormat } = modelInput;
      try {
        workersAiOutput = await this.workersAiRunner.run(this.workersAiModelName, inputWithoutFormat);
      } catch (secondError) {
        throw describeWorkersAiError(secondError);
      }
    }
    return readWorkersAiOutput(workersAiOutput);
  }
}
