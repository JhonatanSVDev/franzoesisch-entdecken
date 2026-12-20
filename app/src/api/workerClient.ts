import { File, Paths } from 'expo-file-system';
import type { DifficultyMode } from '../persistence/settingsRepository';
import type { PronunciationWordAssessment } from '../practice/scoring/pronunciationTypes';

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
  /** Test mode only: German feedback text → Spanish translation by the model (for the developer). */
  spanishDebug?: Record<string, string>;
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

/** Values the debug panel must never show (see debug/redactSecrets). */
export function secretsHiddenFromDebug(): string[] {
  return [appSharedToken];
}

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

export interface OpenAnswerRequest {
  question: string;
  suggestedAnswer: string;
  /** Exercise-specific hint for the language model (from the lesson file), e.g. "Any first name is correct." */
  noteForModel?: string;
  /** Lesson difficulty (PRD v7 §3.3); omitted outside lessons. */
  difficultyMode?: DifficultyMode;
  /** Only in the test mode: the model also translates its feedback into Spanish (debug/debugVisibility). */
  includeSpanishDebug?: true;
}

/** Form fields of POST /assess-open. */
export function openAnswerTextFields(openAnswerRequest: OpenAnswerRequest): Record<string, string> {
  const textFields: Record<string, string> = { question: openAnswerRequest.question, suggestedAnswer: openAnswerRequest.suggestedAnswer };
  if (openAnswerRequest.noteForModel) textFields.noteForModel = openAnswerRequest.noteForModel;
  if (openAnswerRequest.difficultyMode) textFields.difficultyMode = openAnswerRequest.difficultyMode;
  if (openAnswerRequest.includeSpanishDebug) textFields.includeSpanishDebug = '1';
  return textFields;
}

/** Feedback is always German (the Worker enforces it). */
export function assessOpenAnswer(wavFileUri: string, openAnswerRequest: OpenAnswerRequest) {
  return postAudioToWorker('/assess-open', wavFileUri, openAnswerTextFields(openAnswerRequest), isOpenAnswerAssessmentResponse);
}

export interface WritingAssessmentRequest {
  taskGerman: string;
  receivedMessage?: string;
  modelAnswers: string[];
  learnerText: string;
  noteForModel?: string;
  /** From the lesson (Ep. 6 L4: formal register, greeting, closing); a missing greeting or closing is then the only correction. */
  writingCriteria?: string;
  difficultyMode?: DifficultyMode;
  /** Only in the test mode: the model also translates its feedback into Spanish. */
  includeSpanishDebug?: true;
}

/** Same feedback fields as the open spoken answer, without a transcript (the text is the learner's own). */
export type WritingAssessmentResponse = Omit<OpenAnswerAssessmentResponse, 'transcript'>;

function isWritingAssessmentResponse(candidateBody: unknown): candidateBody is WritingAssessmentResponse {
  const responseFields = candidateBody as Partial<WritingAssessmentResponse> | null;
  return typeof responseFields?.praiseGerman === 'string' && typeof responseFields.resultType === 'string';
}

/** POST /assess-writing (Schreiben, PRD v6): the Worker keeps 300 characters (the first 200 and the last 100); nothing is stored. */
export async function assessWriting(writingRequest: WritingAssessmentRequest): Promise<WorkerCallOutcome<WritingAssessmentResponse>> {
  const requestStartTime = Date.now();
  const elapsedMilliseconds = () => Date.now() - requestStartTime;
  if (!isWorkerConfigured()) {
    return { succeeded: false, failureKind: 'notConfigured', failureDetails: 'EXPO_PUBLIC_WORKER_URL / EXPO_PUBLIC_APP_SHARED_TOKEN missing in app/.env', rawResponseBody: null, latencyMilliseconds: 0 };
  }
  let httpResponse: Response;
  try {
    httpResponse = await fetchWithTimeout(
      '/assess-writing',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(writingRequest) },
      REQUEST_TIMEOUT_MILLISECONDS,
    );
  } catch (networkError) {
    const isTimeout = networkError instanceof Error && networkError.name === 'AbortError';
    return {
      succeeded: false,
      failureKind: isTimeout ? 'timeout' : 'network',
      failureDetails: networkError instanceof Error ? networkError.message : String(networkError),
      rawResponseBody: null,
      latencyMilliseconds: elapsedMilliseconds(),
    };
  }
  let rawResponseBody: unknown = null;
  try {
    rawResponseBody = await httpResponse.json();
  } catch {
    rawResponseBody = null;
  }
  if (!httpResponse.ok) {
    return { succeeded: false, failureKind: 'httpError', failureDetails: `HTTP ${httpResponse.status}`, rawResponseBody, latencyMilliseconds: elapsedMilliseconds() };
  }
  if (!isWritingAssessmentResponse(rawResponseBody)) {
    return { succeeded: false, failureKind: 'invalidResponse', failureDetails: 'Unexpected response shape', rawResponseBody, latencyMilliseconds: elapsedMilliseconds() };
  }
  return { succeeded: true, responseBody: rawResponseBody, rawResponseBody, latencyMilliseconds: elapsedMilliseconds() };
}

/** GET /content/v4/manifest.json (schema v5, season 2) — null when the Worker is unreachable or not configured. */
export async function fetchContentManifestText(): Promise<string | null> {
  if (!isWorkerConfigured()) return null;
  const manifestResponse = await fetchWithTimeout('/content/v4/manifest.json', { method: 'GET' }, REQUEST_TIMEOUT_MILLISECONDS);
  if (!manifestResponse.ok) throw new Error(`manifest HTTP ${manifestResponse.status}`);
  return manifestResponse.text();
}

/** GET /content/v4/<relativePath> — the raw bytes of one published content file. */
export async function fetchContentFileBytes(relativePath: string): Promise<Uint8Array> {
  const fileResponse = await fetchWithTimeout(`/content/v4/${relativePath}`, { method: 'GET' }, 30_000);
  if (!fileResponse.ok) throw new Error(`${relativePath}: HTTP ${fileResponse.status}`);
  return new Uint8Array(await fileResponse.arrayBuffer());
}
