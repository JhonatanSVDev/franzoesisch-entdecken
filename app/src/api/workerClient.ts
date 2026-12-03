import { File } from 'expo-file-system';
import type { UiLanguage } from '../i18n/uiText';
import type { FeedbackResultType, PronunciationWordAssessment } from '../scoring/resultMapping';

const workerBaseUrl = (process.env.EXPO_PUBLIC_WORKER_URL ?? '').replace(/\/+$/, '');
const appSharedToken = process.env.EXPO_PUBLIC_APP_SHARED_TOKEN ?? '';
const REQUEST_TIMEOUT_MILLISECONDS = 12_000;

export interface ScriptedAssessmentResponse {
  recognitionStatus: string;
  transcript: string;
  words: PronunciationWordAssessment[];
}

export interface OpenAnswerAssessmentResponse {
  transcript: string;
  isMeaningfulAnswer: boolean;
  praiseGerman: string;
  correctionGerman: string | null;
  correctedSentence: string | null;
  resultType: FeedbackResultType;
  usedFallbackFeedback?: boolean;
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

export function assessScriptedPronunciation(wavFileUri: string, referenceText: string) {
  return postAudioToWorker('/assess-scripted', wavFileUri, { referenceText }, isScriptedAssessmentResponse);
}

/** feedbackLanguage: language the LLM writes praise/correction in ('de' in the real app, 'es' for testing). */
export function assessOpenAnswer(wavFileUri: string, question: string, suggestedAnswer: string, feedbackLanguage: UiLanguage) {
  return postAudioToWorker('/assess-open', wavFileUri, { question, suggestedAnswer, feedbackLanguage }, isOpenAnswerAssessmentResponse);
}
