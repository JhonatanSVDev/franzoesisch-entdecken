import { isRequestFromOurApp, registerRequestWithinDailyLimit } from './accessControl';
import { AzureSpeechError, recognizeFrenchSpeech } from './azureSpeech';
import { ClientRequestError, createErrorResponse, createJsonResponse } from './httpResponses';
import { readIncomingAudioRequest } from './incomingAudioRequest';
import { createFeedbackLanguageModel } from './languageModel/createFeedbackLanguageModel';
import { parseFeedbackLanguage, type OpenAnswerFeedback } from './languageModel/feedbackLanguageModel';
import {
  GENERIC_POSITIVE_FEEDBACK,
  NOTHING_HEARD_FEEDBACK,
  validateOpenAnswerFeedback,
} from './languageModel/validateOpenAnswerFeedback';
import type { WorkerEnvironment } from './workerEnvironment';

/** POST /assess-scripted — form fields: audio (WAV), referenceText */
async function handleScriptedAssessment(request: Request, environment: WorkerEnvironment): Promise<Response> {
  const handlerStartTime = Date.now();
  const { wavAudioBytes, wavAudioFormat, textFields } = await readIncomingAudioRequest(request, ['referenceText']);
  const referenceText = textFields.referenceText ?? '';

  const azureStartTime = Date.now();
  const { simplifiedResult } = await recognizeFrenchSpeech(environment, wavAudioBytes, referenceText);
  const azureDurationMs = Date.now() - azureStartTime;

  return createJsonResponse({
    recognitionStatus: simplifiedResult.recognitionStatus,
    transcript: simplifiedResult.transcript,
    words: simplifiedResult.words,
    audioFormat: wavAudioFormat,
    serverTimings: { azureMs: azureDurationMs, totalMs: Date.now() - handlerStartTime },
  });
}

/** POST /assess-open — form fields: audio (WAV), question, suggestedAnswer */
async function handleOpenAnswerAssessment(request: Request, environment: WorkerEnvironment): Promise<Response> {
  const handlerStartTime = Date.now();
  const { wavAudioBytes, wavAudioFormat, textFields } = await readIncomingAudioRequest(
    request,
    ['question', 'suggestedAnswer'],
    ['feedbackLanguage'],
  );
  const feedbackLanguage = parseFeedbackLanguage(textFields.feedbackLanguage);

  const azureStartTime = Date.now();
  const { simplifiedResult } = await recognizeFrenchSpeech(environment, wavAudioBytes);
  const azureDurationMs = Date.now() - azureStartTime;
  const transcript = simplifiedResult.transcript.trim();

  let openAnswerFeedback: OpenAnswerFeedback;
  let usedFallbackFeedback = false;
  let languageModelProblem: string | null = null;
  const languageModelStartTime = Date.now();

  if (transcript === '') {
    openAnswerFeedback = NOTHING_HEARD_FEEDBACK[feedbackLanguage];
  } else {
    const feedbackLanguageModel = createFeedbackLanguageModel(environment);
    try {
      const rawModelFeedback = await feedbackLanguageModel.generateOpenAnswerFeedback({
        characterQuestion: textFields.question ?? '',
        suggestedAnswer: textFields.suggestedAnswer ?? '',
        learnerTranscript: transcript,
        feedbackLanguage,
      });
      const validationResult = validateOpenAnswerFeedback(rawModelFeedback);
      if (validationResult.isValid) {
        openAnswerFeedback = validationResult.feedback;
      } else {
        openAnswerFeedback = GENERIC_POSITIVE_FEEDBACK[feedbackLanguage];
        usedFallbackFeedback = true;
        languageModelProblem = `invalid JSON: ${validationResult.validationProblem}`;
      }
    } catch (languageModelError) {
      openAnswerFeedback = GENERIC_POSITIVE_FEEDBACK[feedbackLanguage];
      usedFallbackFeedback = true;
      languageModelProblem = languageModelError instanceof Error ? languageModelError.message : String(languageModelError);
    }
  }

  return createJsonResponse({
    transcript,
    ...openAnswerFeedback,
    recognitionStatus: simplifiedResult.recognitionStatus,
    usedFallbackFeedback,
    languageModelProblem,
    audioFormat: wavAudioFormat,
    serverTimings: {
      azureMs: azureDurationMs,
      languageModelMs: transcript === '' ? 0 : Date.now() - languageModelStartTime,
      totalMs: Date.now() - handlerStartTime,
    },
  });
}

const ROUTE_HANDLERS: Record<string, (request: Request, environment: WorkerEnvironment) => Promise<Response>> = {
  '/assess-scripted': handleScriptedAssessment,
  '/assess-open': handleOpenAnswerAssessment,
};

export default {
  async fetch(request: Request, environment: WorkerEnvironment): Promise<Response> {
    const requestPath = new URL(request.url).pathname;
    if (request.method === 'GET' && requestPath === '/health') return createJsonResponse({ status: 'ok' });

    const routeHandler = ROUTE_HANDLERS[requestPath];
    if (!routeHandler) return createErrorResponse(404, 'not_found');
    if (request.method !== 'POST') return createErrorResponse(405, 'method_not_allowed');
    if (!isRequestFromOurApp(request, environment)) return createErrorResponse(401, 'unauthorized');
    if (!(await registerRequestWithinDailyLimit(environment))) {
      return createErrorResponse(429, 'daily_limit_reached', `Limit: ${environment.DAILY_REQUEST_LIMIT} requests per day`);
    }

    try {
      return await routeHandler(request, environment);
    } catch (handlerError) {
      if (handlerError instanceof ClientRequestError) {
        return createErrorResponse(handlerError.httpStatus, handlerError.errorCode, handlerError.message);
      }
      if (handlerError instanceof AzureSpeechError) {
        return createErrorResponse(502, 'speech_service_error', handlerError.message);
      }
      console.error('Unexpected error', handlerError);
      return createErrorResponse(500, 'internal_error', handlerError instanceof Error ? handlerError.message : 'unknown');
    }
  },
} satisfies ExportedHandler<WorkerEnvironment>;
