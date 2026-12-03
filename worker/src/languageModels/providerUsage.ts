/**
 * Per-provider daily usage in Workers KV: request count (for the provider's own daily cap) and
 * input/output tokens (readable through GET /usage). KV has no atomic increment, so counts are
 * approximate — fine as a safety net for a private spike.
 */
import type { TokenUsage } from './feedbackLanguageModel';

export interface ProviderDailyUsage {
  requests: number;
  failures: number;
  inputTokens: number;
  outputTokens: number;
}

/** Minimal KV surface used here (makes tests easy with an in-memory map). */
export interface UsageKeyValueStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

const USAGE_RETENTION_SECONDS = 60 * 60 * 24 * 35; // keep about a month for /usage

export function todayAsIsoDate(currentDate = new Date()): string {
  return currentDate.toISOString().slice(0, 10);
}

function buildUsageKey(providerName: string, isoDate: string): string {
  return `usage:${isoDate}:${providerName}`;
}

const EMPTY_USAGE: ProviderDailyUsage = { requests: 0, failures: 0, inputTokens: 0, outputTokens: 0 };

export async function readProviderDailyUsage(usageStore: UsageKeyValueStore, providerName: string, isoDate: string): Promise<ProviderDailyUsage> {
  const storedText = await usageStore.get(buildUsageKey(providerName, isoDate));
  if (!storedText) return { ...EMPTY_USAGE };
  try {
    return { ...EMPTY_USAGE, ...(JSON.parse(storedText) as Partial<ProviderDailyUsage>) };
  } catch {
    return { ...EMPTY_USAGE };
  }
}

export async function recordProviderCall(
  usageStore: UsageKeyValueStore,
  providerName: string,
  callOutcome: { succeeded: boolean; tokenUsage: TokenUsage | null },
  isoDate = todayAsIsoDate(),
): Promise<void> {
  const previousUsage = await readProviderDailyUsage(usageStore, providerName, isoDate);
  const updatedUsage: ProviderDailyUsage = {
    requests: previousUsage.requests + 1,
    failures: previousUsage.failures + (callOutcome.succeeded ? 0 : 1),
    inputTokens: previousUsage.inputTokens + (callOutcome.tokenUsage?.inputTokens ?? 0),
    outputTokens: previousUsage.outputTokens + (callOutcome.tokenUsage?.outputTokens ?? 0),
  };
  await usageStore.put(buildUsageKey(providerName, isoDate), JSON.stringify(updatedUsage), { expirationTtl: USAGE_RETENTION_SECONDS });
}

export async function hasProviderReachedDailyLimit(
  usageStore: UsageKeyValueStore,
  providerName: string,
  dailyRequestLimit: number,
  isoDate = todayAsIsoDate(),
): Promise<boolean> {
  const todaysUsage = await readProviderDailyUsage(usageStore, providerName, isoDate);
  return todaysUsage.requests >= dailyRequestLimit;
}
