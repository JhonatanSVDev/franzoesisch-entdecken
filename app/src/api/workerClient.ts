import { File, Paths } from 'expo-file-system';
import type { UiLanguage } from '../i18n/uiText';
import type { PronunciationWordAssessment } from '../scoring/pronunciationTypes';

const workerBaseUrl = (process.env.EXPO_PUBLIC_WORKER_URL ?? '').replace(/\/+$/, '');
const appSharedToken = process.env.EXPO_PUBLIC_APP_SHARED_TOKEN ?? '';
const REQUEST_TIMEOUT_MILLISECONDS = 12_000;

export interface ScriptedAssessmentResponse {
  recognitionStatus: string;
  transcript: string;
  words: PronunciationWordAssessment[];
  /** false when Azure rejected phoneme granularity and only word scores came back. */
  phonemeDetailAvailable?: boolean;
}

/** "neutral" = no language model could judge the answer: show praise only, no result label. */
export type OpenAnswerResultType = 'perfekt' | 'fast' | 'nochmalZusammen' | 'neutral';

export interface OpenAnswerAssessmentResponse {
  transcript: string;
  isMeaningfulAnswer: boolean | null;
  praiseGerman: string;
  correctionGerman: string | null;
  correctedSentence: string | null;
  /** French example answer the Worker suggests when the answer did not fit the question (else null/absent). */
  exampleSuggestion?: string | null;
  resultType: OpenAnswerResultType;
  usedFallbackFeedback?: boolean;
  languageModelProvider?: string | null;
  languageModelMs?: number;
  providerFailures?: { provider: string; reason: string; attempts: number; milliseconds: number }[];
}

export type WorkerFailureKind = 'notConfigured' | 'network' | 'timeout' | 'httpError' | 'invalidResponse';

/** Every call returns latency and raw JSON for the debug panel, whether it worked or not. */
export type WorkerCallOutcome<ResponseBody> =
  | { succeeded: true; responseBody: ResponseBody; rawResponseBody: unknown; latencyMilliseconds: number }
  | {
      succeeded: false;
      failureKind: WorkerFailureKind;
      failureDetails: string;
      rawResponseBody: unknown;
      latencyMilliseconds: number;
    };

export function isWorkerConfigured(): boolean {
  return workerBaseUrl.startsWith('https://') && appSharedToken.length > 0;
}

async function postAudioToWorker<ResponseBody>(
  endpointPath: string,
  wavFileUri: string,
  textFields: Record<string, string>,
  isExpectedShape: (candidateBody: unknown) => candidateBody is ResponseBody,
): Promise<WorkerCallOutcome<ResponseBody>> {
  const requestStartTime = Date.now();
  const elapsedMilliseconds = () => Date.now() - requestStartTime;
  if (!isWorkerConfigured()) {
    return {
      succeeded: false,
      failureKind: 'notConfigured',
      failureDetails: 'EXPO_PUBLIC_WORKER_URL / EXPO_PUBLIC_APP_SHARED_TOKEN missing in app/.env',
      rawResponseBody: null,
      latencyMilliseconds: 0,
    };
  }

  const multipartForm = new FormData();
  // Expo SDK 58's fetch no longer accepts React Native's { uri, name, type } parts
  // ("Unsupported FormDataPart implementation"); an expo-file-system File implements Blob.
  multipartForm.append('audio', new File(wavFileUri), 'recording.wav');
  for (const [fieldName, fieldValue] of Object.entries(textFields)) multipartForm.append(fieldName, fieldValue);

  const timeoutController = new AbortController();
  const timeoutHandle = setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MILLISECONDS);
  let httpResponse: Response;
  try {
    httpResponse = await fetch(`${workerBaseUrl}${endpointPath}`, {
      method: 'POST',
      headers: { 'X-App-Token': appSharedToken },
      body: multipartForm,
      signal: timeoutController.signal,
    });
  } catch (networkError) {
    clearTimeout(timeoutHandle);
    const isTimeout = timeoutController.signal.aborted;
    return {
      succeeded: false,
      failureKind: isTimeout ? 'timeout' : 'network',
      failureDetails: networkError instanceof Error ? networkError.message : String(networkError),
      rawResponseBody: null,
      latencyMilliseconds: elapsedMilliseconds(),
    };
  }

  clearTimeout(timeoutHandle);
  let rawResponseBody: unknown = null;
  try {
    rawResponseBody = await httpResponse.json();
  } catch {
    rawResponseBody = null;
  }
  if (!httpResponse.ok) {
    return {
      succeeded: false,
      failureKind: 'httpError',
      failureDetails: `HTTP ${httpResponse.status}`,
      rawResponseBody,
      latencyMilliseconds: elapsedMilliseconds(),
    };
  }
  if (!isExpectedShape(rawResponseBody)) {
    return {
      succeeded: false,
      failureKind: 'invalidResponse',
      failureDetails: 'Unexpected response shape',
      rawResponseBody,
      latencyMilliseconds: elapsedMilliseconds(),
    };
  }
  return { succeeded: true, responseBody: rawResponseBody, rawResponseBody, latencyMilliseconds: elapsedMilliseconds() };
}

function isScriptedAssessmentResponse(candidateBody: unknown): candidateBody is ScriptedAssessmentResponse {
  const responseFields = candidateBody as Partial<ScriptedAssessmentResponse> | null;
  return typeof responseFields?.transcript === 'string' && Array.isArray(responseFields.words);
}

function isOpenAnswerAssessmentResponse(candidateBody: unknown): candidateBody is OpenAnswerAssessmentResponse {
  const responseFields = candidateBody as Partial<OpenAnswerAssessmentResponse> | null;
  return (
    typeof responseFields?.transcript === 'string' &&
    typeof responseFields.praiseGerman === 'string' &&
    typeof responseFields.resultType === 'string'
  );
}

async function fetchWithTimeout(endpointPath: string, requestInit: RequestInit, timeoutMilliseconds: number): Promise<Response> {
  const timeoutController = new AbortController();
  const timeoutHandle = setTimeout(() => timeoutController.abort(), timeoutMilliseconds);
  try {
    return await fetch(`${workerBaseUrl}${endpointPath}`, {
      ...requestInit,
      headers: { ...(requestInit.headers as Record<string, string> | undefined), 'X-App-Token': appSharedToken },
      signal: timeoutController.signal,
    });
  } finally {
    clearTimeout(timeoutHandle);
  }
}

/** GET /config — returns the raw JSON (merged with defaults by the caller) or null when unreachable. */
export async function fetchRemoteAppConfig(): Promise<unknown> {
  if (!isWorkerConfigured()) return null;
  try {
    const configResponse = await fetchWithTimeout('/config', { method: 'GET' }, 5000);
    return configResponse.ok ? await configResponse.json() : null;
  } catch {
    return null;
  }
}

export type SpeechSpeed = 'normal' | 'slow';
export type SpeechAudioFormat = 'mp3' | 'wav';

export interface SpeechAudioRequest {
  text: string;
  /** "claire", "narrator" or an explicit fr-FR-…Neural voice name. */
  voice: string;
  speed: SpeechSpeed;
  format: SpeechAudioFormat;
}

export interface SpeechAudioOutcome {
  fileUri: string;
  /** hit = served from the R2 cache, miss = synthesized now, local = already on the phone. */
  cacheStatus: 'hit' | 'miss' | 'local' | 'disabled';
  voiceName: string | null;
  latencyMilliseconds: number;
}

/** Simple stable hash (FNV-1a) for local cache file names. */
function hashForFileName(plainText: string): string {
  let hashValue = 0x811c9dc5;
  for (let characterIndex = 0; characterIndex < plainText.length; characterIndex++) {
    hashValue ^= plainText.charCodeAt(characterIndex);
    hashValue = Math.imul(hashValue, 0x01000193) >>> 0;
  }
  return hashValue.toString(16).padStart(8, '0');
}

/**
 * POST /tts — downloads the Azure neural TTS audio (MP3 for listening, WAV for calibration) into
 * the app cache and returns the local file. Already-downloaded audio is reused without a request.
 * Throws when the Worker is unreachable (the caller falls back to the device voice).
 */
export async function fetchSpeechAudioFile(speechRequest: SpeechAudioRequest): Promise<SpeechAudioOutcome> {
  const requestStartTime = Date.now();
  const localFile = new File(
    Paths.cache,
    `tts-${hashForFileName([speechRequest.voice, speechRequest.speed, speechRequest.format, speechRequest.text].join('|'))}.${speechRequest.format}`,
  );
  if (localFile.exists) return { fileUri: localFile.uri, cacheStatus: 'local', voiceName: null, latencyMilliseconds: 0 };
  if (!isWorkerConfigured()) throw new Error('Worker not configured');

  const speechResponse = await fetchWithTimeout(
    '/tts',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(speechRequest) },
    REQUEST_TIMEOUT_MILLISECONDS,
  );
  if (!speechResponse.ok) throw new Error(`TTS HTTP ${speechResponse.status}`);
  const audioBytes = new Uint8Array(await speechResponse.arrayBuffer());
  if (audioBytes.length === 0) throw new Error('TTS returned no audio');
  await localFile.write(audioBytes);
  const cacheHeader = speechResponse.headers.get('X-Tts-Cache');
  return {
    fileUri: localFile.uri,
    cacheStatus: cacheHeader === 'hit' || cacheHeader === 'miss' ? cacheHeader : 'disabled',
    voiceName: speechResponse.headers.get('X-Tts-Voice'),
    latencyMilliseconds: Date.now() - requestStartTime,
  };
}

export function assessScriptedPronunciation(wavFileUri: string, referenceText: string) {
  return postAudioToWorker('/assess-scripted', wavFileUri, { referenceText }, isScriptedAssessmentResponse);
}

/** feedbackLanguage: language the LLM writes praise/correction in ('de' in the real app, 'es' for testing). */
export function assessOpenAnswer(wavFileUri: string, question: string, suggestedAnswer: string, feedbackLanguage: UiLanguage) {
  return postAudioToWorker('/assess-open', wavFileUri, { question, suggestedAnswer, feedbackLanguage }, isOpenAnswerAssessmentResponse);
}
