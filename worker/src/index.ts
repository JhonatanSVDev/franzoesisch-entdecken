import { isRequestFromOurApp, registerRequestWithinDailyLimit } from './accessControl';
import { CONTENT_ROUTE_PREFIX, handleContentRequest } from './contentRoutes';
import { AzureSpeechError, recognizeFrenchSpeech, AzureRecognitionResponseError } from './azureSpeech';
import {
  AzureTextToSpeechError,
  buildSpeechCacheKey,
  getSpeechContentType,
  listFrenchVoices,
  parseTextToSpeechRequest,
  synthesizeFrenchSpeech,
} from './azureTextToSpeech';
import { ClientRequestError, createErrorResponse, createJsonResponse } from './httpResponses';
import { readIncomingAudioRequest } from './incomingAudioRequest';
import { createLanguageModelChain, parseLanguageModelChain } from './languageModels/createLanguageModelChain';
import { type LanguageModelChainOutcome } from './languageModels/languageModelChain';
import { assessOpenAnswerWithSafetyRules } from './languageModels/openAnswerSafetyRules';
import {
  buildEvaluationRequest,
  buildWritingEvaluationRequest,
  findExpectationProblems,
  PROMPT_EVALUATION_CASES,
  WRITING_EVALUATION_CASES,
} from './languageModels/promptEvaluationCases';
import { readProviderDailyUsage, todayAsIsoDate } from './languageModels/providerUsage';
import { NOTHING_HEARD_FEEDBACK } from './languageModels/validateOpenAnswerFeedback';
import { isReadAloudRequest, parseMinimumSimilarity } from './languageModels/readAloudRules';
import { parseDifficultyMode } from './languageModels/difficultyMode';
import { parseWritingRequest } from './languageModels/parseWritingRequest';
import { assessWritingWithSafetyRules } from './languageModels/writingSafetyRules';
import { buildRemoteAppConfig } from './remoteAppConfig';
import type { WorkerEnvironment } from './workerEnvironment';

type RouteHandler = (request: Request, environment: WorkerEnvironment) => Promise<Response>;

class DailyLimitReachedError extends Error {}

async function requireDailyBudget(environment: WorkerEnvironment): Promise<void> {
  if (!(await registerRequestWithinDailyLimit(environment))) {
    throw new DailyLimitReachedError(`Limit: ${environment.DAILY_REQUEST_LIMIT} requests per day`);
  }
}

/** POST /assess-scripted — form fields: audio (WAV), referenceText */
function readBestHypothesis(azureResponseBody: unknown): unknown {
  if (typeof azureResponseBody !== 'object' || azureResponseBody === null) return null;
  const nBest = (azureResponseBody as { NBest?: unknown }).NBest;
  return Array.isArray(nBest) ? nBest[0] ?? null : azureResponseBody;
}

async function handleScriptedAssessment(request: Request, environment: WorkerEnvironment): Promise<Response> {
  await requireDailyBudget(environment);
  const handlerStartTime = Date.now();
  const { wavAudioBytes, wavAudioFormat, textFields } = await readIncomingAudioRequest(request, ['referenceText'], ['includeRawAzure']);
  const referenceText = textFields.referenceText ?? '';

  const azureStartTime = Date.now();
  const { simplifiedResult, phonemeDetailAvailable, azureResponseBody } = await recognizeFrenchSpeech(environment, wavAudioBytes, referenceText);
  const azureDurationMs = Date.now() - azureStartTime;

  return createJsonResponse({
    recognitionStatus: simplifiedResult.recognitionStatus,
    transcript: simplifiedResult.transcript,
    words: simplifiedResult.words,
    phonemeDetailAvailable,
    audioFormat: wavAudioFormat,
    serverTimings: { azureMs: azureDurationMs, totalMs: Date.now() - handlerStartTime },
    // Calibration/debugging only: Azure's raw best hypothesis (text and scores, never audio).
    ...(textFields.includeRawAzure === '1' ? { azureRawBestHypothesis: readBestHypothesis(azureResponseBody) } : {}),
  });
}

/**
 * POST /assess-open — form fields: audio (WAV), question, suggestedAnswer, optional noteForModel,
 * difficultyMode, includeSpanishDebug ("1" only in the app's test mode) and readAloud ("1"; the fixed
 * question of «Lies deine Rede vor!» also counts, see readAloudRules.ts). feedbackLanguage is
 * accepted but ignored: feedback is always German.
 */
async function handleOpenAnswerAssessment(request: Request, environment: WorkerEnvironment): Promise<Response> {
  await requireDailyBudget(environment);
  const handlerStartTime = Date.now();
  const { wavAudioBytes, wavAudioFormat, textFields } = await readIncomingAudioRequest(
    request,
    ['question', 'suggestedAnswer'],
    ['feedbackLanguage', 'noteForModel', 'difficultyMode', 'includeSpanishDebug', 'readAloud'],
  );
  const difficultyMode = parseDifficultyMode(textFields.difficultyMode);
  const isReadAloud = isReadAloudRequest(textFields);

  const azureStartTime = Date.now();
  const { simplifiedResult } = await recognizeFrenchSpeech(environment, wavAudioBytes);
  const azureDurationMs = Date.now() - azureStartTime;
  const transcript = simplifiedResult.transcript.trim();

  let chainOutcome: LanguageModelChainOutcome;
  if (transcript === '') {
    chainOutcome = {
      feedback: NOTHING_HEARD_FEEDBACK,
      languageModelProvider: null,
      languageModelMs: 0,
      providerFailures: [],
      usedFallbackFeedback: false,
      totalTokenUsage: { inputTokens: 0, outputTokens: 0 },
    };
  } else {
    chainOutcome = await assessOpenAnswerWithSafetyRules(
      createLanguageModelChain(environment),
      {
        characterQuestion: textFields.question ?? '',
        suggestedAnswer: textFields.suggestedAnswer ?? '',
        learnerTranscript: transcript,
        noteForModel: textFields.noteForModel,
        ...(difficultyMode ? { difficultyMode } : {}),
        ...(textFields.includeSpanishDebug === '1' ? { includeSpanishDebug: true } : {}),
        ...(isReadAloud ? { readAloud: { minimumSimilarity: parseMinimumSimilarity(environment.READ_ALOUD_MINIMUM_SIMILARITY) } } : {}),
      },
      { usageStore: environment.RATE_LIMIT_KV },
    );
  }

  return createJsonResponse({
    transcript,
    ...chainOutcome.feedback,
    recognitionStatus: simplifiedResult.recognitionStatus,
    usedFallbackFeedback: chainOutcome.usedFallbackFeedback,
    languageModelProvider: chainOutcome.languageModelProvider,
    languageModelMs: chainOutcome.languageModelMs,
    providerFailures: chainOutcome.providerFailures,
    audioFormat: wavAudioFormat,
    serverTimings: {
      azureMs: azureDurationMs,
      languageModelMs: chainOutcome.languageModelMs,
      totalMs: Date.now() - handlerStartTime,
    },
  });
}

/**
 * POST /assess-writing — JSON {taskGerman, receivedMessage?, modelAnswers[], learnerText, noteForModel?, writingCriteria?, difficultyMode?, includeSpanishDebug?}.
 * Same chain, JSON shape and neutral fallback as /assess-open; the model sees at most 300 characters
 * of the text (the first 200 and the last 100).
 * Nothing is stored.
 */
async function handleWritingAssessment(request: Request, environment: WorkerEnvironment): Promise<Response> {
  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    throw new ClientRequestError(400, 'invalid_body', 'JSON body expected');
  }
  const writingRequest = parseWritingRequest(requestBody);
  await requireDailyBudget(environment);
  const handlerStartTime = Date.now();
  const chainOutcome = await assessWritingWithSafetyRules(createLanguageModelChain(environment), writingRequest, { usageStore: environment.RATE_LIMIT_KV });
  return createJsonResponse({
    ...chainOutcome.feedback,
    usedFallbackFeedback: chainOutcome.usedFallbackFeedback,
    languageModelProvider: chainOutcome.languageModelProvider,
    languageModelMs: chainOutcome.languageModelMs,
    providerFailures: chainOutcome.providerFailures,
    serverTimings: { languageModelMs: chainOutcome.languageModelMs, totalMs: Date.now() - handlerStartTime },
  });
}

/**
 * POST /tts — JSON {text, voice: "claire"|"narrator"|"fr-FR-…Neural", speed: "normal"|"slow", format: "mp3"|"wav"}.
 * Served from the R2 cache when possible; only a cache miss counts against the daily limit.
 */
async function handleTextToSpeech(request: Request, environment: WorkerEnvironment): Promise<Response> {
  const handlerStartTime = Date.now();
  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    throw new ClientRequestError(400, 'invalid_body', 'JSON body expected');
  }
  const speechRequest = parseTextToSpeechRequest(requestBody, environment);
  const cacheKey = await buildSpeechCacheKey(speechRequest);
  const responseHeaders = {
    'Content-Type': getSpeechContentType(speechRequest.audioFormat),
    'Cache-Control': 'private, max-age=86400',
    'X-Tts-Voice': speechRequest.voiceName,
  };

  const cachedAudio = await environment.CONTENT_BUCKET?.get(cacheKey);
  if (cachedAudio) {
    return new Response(cachedAudio.body, {
      headers: { ...responseHeaders, 'X-Tts-Cache': 'hit', 'X-Server-Ms': String(Date.now() - handlerStartTime) },
    });
  }

  await requireDailyBudget(environment);
  const synthesizedAudio = await synthesizeFrenchSpeech(environment, speechRequest);
  await environment.CONTENT_BUCKET?.put(cacheKey, synthesizedAudio, {
    httpMetadata: { contentType: responseHeaders['Content-Type'] },
    customMetadata: { voice: speechRequest.voiceName, speed: speechRequest.speed },
  });
  return new Response(synthesizedAudio, {
    headers: {
      ...responseHeaders,
      'X-Tts-Cache': environment.CONTENT_BUCKET ? 'miss' : 'disabled',
      'X-Server-Ms': String(Date.now() - handlerStartTime),
    },
  });
}

/** GET /config — thresholds, function words and voices for the app (cached there). */
async function handleRemoteConfig(_request: Request, environment: WorkerEnvironment): Promise<Response> {
  return createJsonResponse(buildRemoteAppConfig(environment));
}

/** GET /usage?days=7 — per-provider requests and tokens per day, plus the active chain. */
async function handleUsageReport(request: Request, environment: WorkerEnvironment): Promise<Response> {
  const requestedDays = Number.parseInt(new URL(request.url).searchParams.get('days') ?? '7', 10);
  const numberOfDays = Math.min(Math.max(Number.isFinite(requestedDays) ? requestedDays : 7, 1), 31);
  const providerNames = ['workersAi', 'claude', 'gemini'];
  const usageByDay: Record<string, Record<string, unknown>> = {};
  for (let dayOffset = 0; dayOffset < numberOfDays; dayOffset++) {
    const isoDate = todayAsIsoDate(new Date(Date.now() - dayOffset * 24 * 60 * 60 * 1000));
    const dayUsage: Record<string, unknown> = {};
    for (const providerName of providerNames) {
      const providerUsage = await readProviderDailyUsage(environment.RATE_LIMIT_KV, providerName, isoDate);
      if (providerUsage.requests > 0) dayUsage[providerName] = providerUsage;
    }
    dayUsage.workerRequests = Number.parseInt((await environment.RATE_LIMIT_KV.get(`requests:${isoDate}`)) ?? '0', 10) || 0;
    usageByDay[isoDate] = dayUsage;
  }
  return createJsonResponse({
    activeChain: parseLanguageModelChain(environment.LANGUAGE_MODEL_CHAIN),
    claudeEnabled: Boolean(environment.ANTHROPIC_API_KEY) && parseLanguageModelChain(environment.LANGUAGE_MODEL_CHAIN).includes('claude'),
    limits: {
      workerDailyRequests: environment.DAILY_REQUEST_LIMIT,
      workersAiDailyRequests: environment.WORKERS_AI_DAILY_REQUEST_LIMIT ?? '200',
      claudeDailyRequests: environment.CLAUDE_DAILY_REQUEST_LIMIT ?? '100',
    },
    usageByDay,
  });
}

/** GET /tts-voices — fr-FR voices of this Azure resource (to verify names before choosing). */
async function handleVoiceList(_request: Request, environment: WorkerEnvironment): Promise<Response> {
  return createJsonResponse({ voices: await listFrenchVoices(environment) });
}

/**
 * POST /eval-prompt?provider=workersAi — runs the spoken and the written prompt cases against the REAL configured provider(s)
 * (npm run eval:prompt). Each case is one model call and counts against the daily limits.
 */
async function handlePromptEvaluation(request: Request, environment: WorkerEnvironment): Promise<Response> {
  const searchParameters = new URL(request.url).searchParams;
  const requestedProvider = searchParameters.get('provider');
  const requestedWorkersAiModel = searchParameters.get('model');
  if (requestedWorkersAiModel && !/^@cf\/[\w.\-/]+$/.test(requestedWorkersAiModel)) {
    throw new ClientRequestError(400, 'invalid_model', 'model must be a Workers AI model name like @cf/meta/llama-3.3-70b-instruct-fp8-fast');
  }
  const evaluationEnvironment = requestedWorkersAiModel ? { ...environment, WORKERS_AI_MODEL: requestedWorkersAiModel } : environment;
  const chainLinks = createLanguageModelChain(evaluationEnvironment).filter(
    (chainLink) => !requestedProvider || chainLink.languageModel.providerName === requestedProvider,
  );
  if (chainLinks.length === 0) throw new ClientRequestError(400, 'no_provider', 'No configured provider matches');
  const caseResults = [];
  for (const evaluationCase of PROMPT_EVALUATION_CASES) {
    await requireDailyBudget(environment);
    const chainOutcome = await assessOpenAnswerWithSafetyRules(chainLinks, buildEvaluationRequest(evaluationCase), { usageStore: environment.RATE_LIMIT_KV });
    const problems = chainOutcome.usedFallbackFeedback ? ['no provider answered (neutral fallback)'] : findExpectationProblems(chainOutcome.feedback, evaluationCase.expectation);
    caseResults.push({
      caseName: evaluationCase.caseName,
      learnerTranscript: evaluationCase.learnerTranscript,
      passed: problems.length === 0,
      problems,
      languageModelProvider: chainOutcome.languageModelProvider,
      languageModelMs: chainOutcome.languageModelMs,
      providerFailures: chainOutcome.providerFailures,
      tokenUsage: chainOutcome.totalTokenUsage,
      feedback: chainOutcome.feedback,
    });
  }
  for (const writingCase of WRITING_EVALUATION_CASES) {
    await requireDailyBudget(environment);
    const chainOutcome = await assessWritingWithSafetyRules(chainLinks, buildWritingEvaluationRequest(writingCase), { usageStore: environment.RATE_LIMIT_KV });
    const problems = chainOutcome.usedFallbackFeedback ? ['no provider answered (neutral fallback)'] : findExpectationProblems(chainOutcome.feedback, writingCase.expectation);
    caseResults.push({
      caseName: writingCase.caseName,
      learnerTranscript: writingCase.learnerText,
      passed: problems.length === 0,
      problems,
      languageModelProvider: chainOutcome.languageModelProvider,
      languageModelMs: chainOutcome.languageModelMs,
      providerFailures: chainOutcome.providerFailures,
      tokenUsage: chainOutcome.totalTokenUsage,
      feedback: chainOutcome.feedback,
    });
  }
  return createJsonResponse({
    workersAiModel: evaluationEnvironment.WORKERS_AI_MODEL ?? null,
    passedCases: caseResults.filter((caseResult) => caseResult.passed).length,
    totalCases: caseResults.length,
    caseResults,
  });
}

const ROUTE_HANDLERS: Record<string, { method: 'GET' | 'POST'; handler: RouteHandler }> = {
  '/assess-scripted': { method: 'POST', handler: handleScriptedAssessment },
  '/assess-open': { method: 'POST', handler: handleOpenAnswerAssessment },
  '/assess-writing': { method: 'POST', handler: handleWritingAssessment },
  '/tts': { method: 'POST', handler: handleTextToSpeech },
  '/config': { method: 'GET', handler: handleRemoteConfig },
  '/usage': { method: 'GET', handler: handleUsageReport },
  '/tts-voices': { method: 'GET', handler: handleVoiceList },
  '/eval-prompt': { method: 'POST', handler: handlePromptEvaluation },
};

export default {
  async fetch(request: Request, environment: WorkerEnvironment): Promise<Response> {
    const requestPath = new URL(request.url).pathname;
    if (request.method === 'GET' && requestPath === '/health') return createJsonResponse({ status: 'ok' });

    if (requestPath.startsWith(CONTENT_ROUTE_PREFIX)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return createErrorResponse(405, 'method_not_allowed');
      if (!isRequestFromOurApp(request, environment)) return createErrorResponse(401, 'unauthorized');
      return handleContentRequest(request, environment, requestPath);
    }

    const route = ROUTE_HANDLERS[requestPath];
    if (!route) return createErrorResponse(404, 'not_found');
    if (request.method !== route.method) return createErrorResponse(405, 'method_not_allowed');
    if (!isRequestFromOurApp(request, environment)) return createErrorResponse(401, 'unauthorized');

    try {
      return await route.handler(request, environment);
    } catch (handlerError) {
      if (handlerError instanceof DailyLimitReachedError) return createErrorResponse(429, 'daily_limit_reached', handlerError.message);
      if (handlerError instanceof ClientRequestError) {
        return createErrorResponse(handlerError.httpStatus, handlerError.errorCode, handlerError.message);
      }
      if (handlerError instanceof AzureSpeechError || handlerError instanceof AzureRecognitionResponseError || handlerError instanceof AzureTextToSpeechError) {
        return createErrorResponse(502, 'speech_service_error', handlerError.message);
      }
      console.error('Unexpected error', handlerError);
      return createErrorResponse(500, 'internal_error', handlerError instanceof Error ? handlerError.message : 'unknown');
    }
  },
} satisfies ExportedHandler<WorkerEnvironment>;
