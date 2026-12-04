/**
 * Pure helpers for device speech recognition (no React Native imports, so they are unit-tested).
 */

export type RecognitionEventName =
  | 'start'
  | 'audiostart'
  | 'speechstart'
  | 'speechend'
  | 'result'
  | 'nomatch'
  | 'error'
  | 'end'
  | 'prepared'
  | 'stop-requested'
  | 'safety-timeout';

/** One recogniser event, with milliseconds since the learner tapped the button. */
export interface RecognitionEventLogEntry {
  eventName: RecognitionEventName;
  millisecondsSinceStart: number;
  detail?: string;
}

export interface RecognitionResultSnapshot {
  transcript: string;
  isFinal: boolean;
}

export type TranscriptSource = 'final' | 'interim' | 'none';

export interface SelectedTranscript {
  transcript: string;
  transcriptSource: TranscriptSource;
}

/**
 * Final results win (joined, for recognisers that split one utterance into several final segments).
 * If no non-empty final result arrived — e.g. the recogniser ended with "nomatch" after the learner
 * spoke — the last non-empty interim result is used instead of reporting "nothing heard".
 */
export function selectRecognizedTranscript(receivedResults: readonly RecognitionResultSnapshot[]): SelectedTranscript {
  const finalTranscript = receivedResults
    .filter((receivedResult) => receivedResult.isFinal)
    .map((receivedResult) => receivedResult.transcript.trim())
    .filter(Boolean)
    .join(' ');
  if (finalTranscript !== '') return { transcript: finalTranscript, transcriptSource: 'final' };

  const lastInterimResult = [...receivedResults].reverse().find((receivedResult) => !receivedResult.isFinal && receivedResult.transcript.trim() !== '');
  if (lastInterimResult) return { transcript: lastInterimResult.transcript.trim(), transcriptSource: 'interim' };
  return { transcript: '', transcriptSource: 'none' };
}

/**
 * "no-speech" (Android ERROR_NO_MATCH) is not an error for the learner when an interim transcript
 * exists: the recogniser heard the sentence but could not finalise it.
 */
export function shouldIgnoreRecognitionError(errorCode: string | null, selectedTranscript: SelectedTranscript): boolean {
  return (errorCode === 'no-speech' || errorCode === 'speech-timeout') && selectedTranscript.transcriptSource !== 'none';
}

/** Compact one-line-per-event text for the debug panel. */
export function formatRecognitionEventLog(eventLog: readonly RecognitionEventLogEntry[]): string[] {
  return eventLog.map((logEntry) => `${String(logEntry.millisecondsSinceStart).padStart(5, ' ')} ms  ${logEntry.eventName}${logEntry.detail ? `  ${logEntry.detail}` : ''}`);
}
