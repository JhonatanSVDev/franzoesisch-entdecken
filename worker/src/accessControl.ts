import type { WorkerEnvironment } from './workerEnvironment';

export const APP_TOKEN_HEADER_NAME = 'X-App-Token';

/** Compares two strings without returning early, so the time taken does not reveal the token. */
export function areTokensEqual(providedToken: string, expectedToken: string): boolean {
  const providedBytes = new TextEncoder().encode(providedToken);
  const expectedBytes = new TextEncoder().encode(expectedToken);
  let differenceAccumulator = providedBytes.length ^ expectedBytes.length;
  for (let byteIndex = 0; byteIndex < expectedBytes.length; byteIndex++) {
    differenceAccumulator |= (providedBytes[byteIndex] ?? 0) ^ (expectedBytes[byteIndex] ?? 0);
  }
  return differenceAccumulator === 0;
}

export function isRequestFromOurApp(request: Request, environment: WorkerEnvironment): boolean {
  const providedToken = request.headers.get(APP_TOKEN_HEADER_NAME);
  if (!providedToken || !environment.APP_SHARED_TOKEN) return false;
  return areTokensEqual(providedToken, environment.APP_SHARED_TOKEN);
}

/**
 * Counts requests per UTC day in Workers KV. KV is eventually consistent and has no atomic
 * increment, so the limit is approximate — good enough to cap costs for a private spike.
 * Returns true when the request is allowed.
 */
export async function registerRequestWithinDailyLimit(environment: WorkerEnvironment): Promise<boolean> {
  const dailyRequestLimit = Number.parseInt(environment.DAILY_REQUEST_LIMIT, 10) || 300;
  const todayKey = `requests:${new Date().toISOString().slice(0, 10)}`;
  const requestsSoFarToday = Number.parseInt((await environment.RATE_LIMIT_KV.get(todayKey)) ?? '0', 10) || 0;
  if (requestsSoFarToday >= dailyRequestLimit) return false;
  const twoDaysInSeconds = 60 * 60 * 48;
  await environment.RATE_LIMIT_KV.put(todayKey, String(requestsSoFarToday + 1), {
    expirationTtl: twoDaysInSeconds,
  });
  return true;
}
