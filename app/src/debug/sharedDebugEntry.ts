import type { DebugLogEntry } from './debugLog';
import { redactSecretsForDebug } from './redactSecrets';

/**
 * The whole entry as JSON (the panel only shows the first 700 characters), e.g. to send Azure's answer
 * for a test. Tokens and keys are replaced by «[redacted]».
 */
export function buildSharedDebugEntryText(debugEntry: DebugLogEntry, knownSecrets: readonly string[] = []): string {
  return JSON.stringify(
    redactSecretsForDebug({
      cardName: debugEntry.cardName,
      timestamp: debugEntry.timestamp,
      usedMode: debugEntry.usedMode,
      latencyMilliseconds: debugEntry.latencyMilliseconds,
      succeeded: debugEntry.succeeded,
      errorText: debugEntry.errorText,
      ...debugEntry.additionalInfo,
      response: debugEntry.rawResponseBody,
    }, knownSecrets),
    null,
    2,
  );
}
