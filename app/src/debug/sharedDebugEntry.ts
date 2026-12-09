import type { DebugLogEntry } from './debugLog';

/** The whole entry as JSON (the panel only shows the first 700 characters), e.g. to send Azure's answer for a test. */
export function buildSharedDebugEntryText(debugEntry: DebugLogEntry): string {
  return JSON.stringify(
    {
      cardName: debugEntry.cardName,
      timestamp: debugEntry.timestamp,
      usedMode: debugEntry.usedMode,
      latencyMilliseconds: debugEntry.latencyMilliseconds,
      succeeded: debugEntry.succeeded,
      errorText: debugEntry.errorText,
      ...debugEntry.additionalInfo,
      response: debugEntry.rawResponseBody,
    },
    null,
    2,
  );
}
