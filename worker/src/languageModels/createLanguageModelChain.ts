import type { WorkerEnvironment } from '../workerEnvironment';
import { ClaudeFeedbackModel, DEFAULT_CLAUDE_MODEL } from './claudeFeedbackModel';
import { GeminiFeedbackModel } from './geminiFeedbackModel';
import type { LanguageModelChainLink } from './languageModelChain';
import { DEFAULT_WORKERS_AI_MODEL, WorkersAiFeedbackModel, type WorkersAiRunner } from './workersAiFeedbackModel';

export type LanguageModelProviderName = 'workersAi' | 'claude' | 'gemini';

const KNOWN_PROVIDER_NAMES: readonly LanguageModelProviderName[] = ['workersAi', 'claude', 'gemini'];
export const DEFAULT_LANGUAGE_MODEL_CHAIN = 'workersAi';
const DEFAULT_CLAUDE_DAILY_REQUEST_LIMIT = 100;
const DEFAULT_WORKERS_AI_DAILY_REQUEST_LIMIT = 200;

/** "workersAi, claude" → ['workersAi', 'claude']; unknown names and duplicates are ignored. */
export function parseLanguageModelChain(chainSetting: string | undefined): LanguageModelProviderName[] {
  const requestedNames = (chainSetting?.trim() || DEFAULT_LANGUAGE_MODEL_CHAIN).split(',').map((providerName) => providerName.trim());
  const providerNames: LanguageModelProviderName[] = [];
  for (const requestedName of requestedNames) {
    const knownName = KNOWN_PROVIDER_NAMES.find((candidateName) => candidateName.toLowerCase() === requestedName.toLowerCase());
    if (knownName && !providerNames.includes(knownName)) providerNames.push(knownName);
  }
  return providerNames;
}

function parsePositiveInteger(settingValue: string | undefined, defaultValue: number): number {
  const parsedValue = Number.parseInt(settingValue ?? '', 10);
  return Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : defaultValue;
}

/**
 * Builds the chain from LANGUAGE_MODEL_CHAIN (default "workersAi"). Providers whose secret is
 * missing (Claude without ANTHROPIC_API_KEY, Gemini without GEMINI_API_KEY) are skipped silently.
 */
export function createLanguageModelChain(environment: WorkerEnvironment): LanguageModelChainLink[] {
  const chainLinks: LanguageModelChainLink[] = [];
  for (const providerName of parseLanguageModelChain(environment.LANGUAGE_MODEL_CHAIN)) {
    if (providerName === 'workersAi' && environment.AI) {
      chainLinks.push({
        languageModel: new WorkersAiFeedbackModel(environment.AI as unknown as WorkersAiRunner, environment.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL),
        dailyRequestLimit: parsePositiveInteger(environment.WORKERS_AI_DAILY_REQUEST_LIMIT, DEFAULT_WORKERS_AI_DAILY_REQUEST_LIMIT),
      });
    }
    if (providerName === 'claude' && environment.ANTHROPIC_API_KEY) {
      chainLinks.push({
        languageModel: new ClaudeFeedbackModel(environment.ANTHROPIC_API_KEY, environment.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL),
        dailyRequestLimit: parsePositiveInteger(environment.CLAUDE_DAILY_REQUEST_LIMIT, DEFAULT_CLAUDE_DAILY_REQUEST_LIMIT),
      });
    }
    if (providerName === 'gemini' && environment.GEMINI_API_KEY) {
      chainLinks.push({
        languageModel: new GeminiFeedbackModel(environment.GEMINI_API_KEY, environment.GEMINI_MODEL || 'gemini-3.5-flash-lite'),
        dailyRequestLimit: null,
      });
    }
  }
  return chainLinks;
}
