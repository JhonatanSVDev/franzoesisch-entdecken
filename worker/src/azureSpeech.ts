/**
 * Azure AI Speech — "Speech to text REST API for short audio" (≤ 60 s; ≤ 30 s with pronunciation
 * assessment). Docs checked 2026-12-02:
 * https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short
 */
import type { WorkerEnvironment } from './workerEnvironment';

export type WordErrorType = 'None' | 'Mispronunciation' | 'Omission' | 'Insertion';

/**
 * Azure returns phoneme NAMES (IPA/SAPI) only for en-US (SAPI also zh-CN); for fr-FR "Phoneme" is an
 * empty string (checked with a raw response, 2026-12-03). So only the score and the position inside
 * the word are kept. Syllables do carry their spelling (Grapheme, e.g. "vou" / "drais").
 */
export interface AssessedPhoneme {
  /** 1-based position of the phoneme inside the word. */
  positionInWord: number;
  accuracyScore: number;
}

export interface AssessedSyllable {
  grapheme: string;
  accuracyScore: number;
}

export interface AssessedWord {
  word: string;
  accuracyScore: number;
  errorType: WordErrorType;
  /** Present when phoneme granularity was available (calibration data). */
  phonemes?: AssessedPhoneme[];
  syllables?: AssessedSyllable[];
}

export interface SpeechRecognitionResult {
  /** Azure RecognitionStatus: Success, NoMatch, InitialSilenceTimeout, BabbleTimeout, Error */
  recognitionStatus: string;
  transcript: string;
  words: AssessedWord[];
}

export class AzureSpeechError extends Error {}

const SHORT_AUDIO_PATH = '/speech/recognition/conversation/cognitiveservices/v1';

/**
 * Prefers a custom resource endpoint (https://<name>.cognitiveservices.azure.com/stt…) when
 * AZURE_SPEECH_ENDPOINT is set; otherwise uses the regional host built from AZURE_SPEECH_REGION.
 */
export function buildShortAudioRecognitionUrl(environment: Pick<WorkerEnvironment, 'AZURE_SPEECH_REGION' | 'AZURE_SPEECH_ENDPOINT'>): URL {
  const customEndpoint = environment.AZURE_SPEECH_ENDPOINT?.trim().replace(/\/+$/, '');
  const recognitionUrl = customEndpoint
    ? new URL(`${customEndpoint}/stt${SHORT_AUDIO_PATH}`)
    : new URL(`https://${environment.AZURE_SPEECH_REGION.trim()}.stt.speech.microsoft.com${SHORT_AUDIO_PATH}`);
  recognitionUrl.searchParams.set('language', 'fr-FR');
  recognitionUrl.searchParams.set('format', 'detailed');
  recognitionUrl.searchParams.set('profanity', 'raw');
  return recognitionUrl;
}

/** Base64 of the UTF-8 JSON. btoa() alone would break on "plaît", "œuf"… */
export function encodeBase64Utf8(plainText: string): string {
  const utf8Bytes = new TextEncoder().encode(plainText);
  let binaryString = '';
  for (const singleByte of utf8Bytes) binaryString += String.fromCharCode(singleByte);
  return btoa(binaryString);
}

/**
 * withPhonemeDetail adds phoneme granularity (scores per phoneme and syllable). PhonemeAlphabet and
 * NBestPhonemeCount are NOT sent: Azure supports them only for en-US. If Azure rejects phoneme
 * granularity, recognizeFrenchSpeech retries with word granularity (phonemeDetailAvailable = false).
 */
export function buildPronunciationAssessmentHeader(referenceText: string, withPhonemeDetail = false): string {
  const pronunciationAssessmentParameters: Record<string, unknown> = {
    ReferenceText: referenceText,
    GradingSystem: 'HundredMark',
    Granularity: withPhonemeDetail ? 'Phoneme' : 'Word',
    Dimension: 'Comprehensive', // needed for ErrorType per word
    EnableMiscue: true,
  };
  return encodeBase64Utf8(JSON.stringify(pronunciationAssessmentParameters));
}

const KNOWN_ERROR_TYPES: readonly WordErrorType[] = ['None', 'Mispronunciation', 'Omission', 'Insertion'];

function readNumber(candidateValue: unknown): number | undefined {
  return typeof candidateValue === 'number' && Number.isFinite(candidateValue) ? candidateValue : undefined;
}

function isPlainObject(candidateValue: unknown): candidateValue is Record<string, unknown> {
  return typeof candidateValue === 'object' && candidateValue !== null && !Array.isArray(candidateValue);
}

/** Phoneme/syllable scores come flat or nested under PronunciationAssessment, like word scores. */
function readScore(rawEntry: Record<string, unknown>): number {
  const nestedAssessment = isPlainObject(rawEntry.PronunciationAssessment) ? rawEntry.PronunciationAssessment : {};
  return readNumber(rawEntry.AccuracyScore) ?? readNumber(nestedAssessment.AccuracyScore) ?? 0;
}

function simplifyAzurePhonemes(rawPhonemes: unknown): AssessedPhoneme[] | undefined {
  if (!Array.isArray(rawPhonemes) || rawPhonemes.length === 0) return undefined;
  return rawPhonemes.filter(isPlainObject).map((rawPhoneme, phonemeIndex) => ({ positionInWord: phonemeIndex + 1, accuracyScore: readScore(rawPhoneme) }));
}

function simplifyAzureSyllables(rawSyllables: unknown): AssessedSyllable[] | undefined {
  if (!Array.isArray(rawSyllables) || rawSyllables.length === 0) return undefined;
  return rawSyllables.filter(isPlainObject).map((rawSyllable) => ({
    grapheme: String(rawSyllable.Grapheme ?? rawSyllable.Syllable ?? ''),
    accuracyScore: readScore(rawSyllable),
  }));
}

/**
 * Turns Azure's detailed JSON into our small shape. The REST docs show scores flat on each word,
 * while SDK samples nest them under `PronunciationAssessment`; both shapes are accepted.
 */
export function simplifyAzureRecognitionResponse(azureResponseBody: unknown): SpeechRecognitionResult {
  if (!isPlainObject(azureResponseBody)) throw new AzureSpeechError('Azure response is not an object');
  const recognitionStatus = String(azureResponseBody.RecognitionStatus ?? 'Unknown');
  const bestHypothesis = Array.isArray(azureResponseBody.NBest) ? azureResponseBody.NBest[0] : undefined;
  if (!isPlainObject(bestHypothesis)) {
    return {
      recognitionStatus,
      transcript: typeof azureResponseBody.DisplayText === 'string' ? azureResponseBody.DisplayText : '',
      words: [],
    };
  }

  const transcript =
    typeof bestHypothesis.Display === 'string'
      ? bestHypothesis.Display
      : typeof bestHypothesis.Lexical === 'string'
        ? bestHypothesis.Lexical
        : '';

  const rawWords = Array.isArray(bestHypothesis.Words) ? bestHypothesis.Words : [];
  const words: AssessedWord[] = rawWords.filter(isPlainObject).map((rawWord) => {
    const nestedAssessment = isPlainObject(rawWord.PronunciationAssessment) ? rawWord.PronunciationAssessment : {};
    const rawErrorType = rawWord.ErrorType ?? nestedAssessment.ErrorType;
    const errorType = KNOWN_ERROR_TYPES.includes(rawErrorType as WordErrorType) ? (rawErrorType as WordErrorType) : 'None';
    const assessedWord: AssessedWord = {
      word: String(rawWord.Word ?? ''),
      accuracyScore: readNumber(rawWord.AccuracyScore) ?? readNumber(nestedAssessment.AccuracyScore) ?? 0,
      errorType,
    };
    const phonemes = simplifyAzurePhonemes(rawWord.Phonemes);
    if (phonemes) assessedWord.phonemes = phonemes;
    const syllables = simplifyAzureSyllables(rawWord.Syllables);
    if (syllables) assessedWord.syllables = syllables;
    return assessedWord;
  });
  return { recognitionStatus, transcript, words };
}

async function postAudioToAzure(environment: WorkerEnvironment, wavAudioBytes: ArrayBuffer, pronunciationAssessmentHeader: string | null): Promise<Response> {
  const requestHeaders: Record<string, string> = {
    'Ocp-Apim-Subscription-Key': environment.AZURE_SPEECH_KEY,
    'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
    Accept: 'application/json',
  };
  if (pronunciationAssessmentHeader) requestHeaders['Pronunciation-Assessment'] = pronunciationAssessmentHeader;
  return fetch(buildShortAudioRecognitionUrl(environment), { method: 'POST', headers: requestHeaders, body: wavAudioBytes });
}

/**
 * Sends the WAV to Azure. Pass referenceText to enable pronunciation assessment; phoneme detail
 * (IPA, 3 best phonemes) is requested too and silently dropped if Azure rejects it with HTTP 400.
 */
export async function recognizeFrenchSpeech(
  environment: WorkerEnvironment,
  wavAudioBytes: ArrayBuffer,
  referenceText?: string,
): Promise<{ simplifiedResult: SpeechRecognitionResult; azureResponseBody: unknown; phonemeDetailAvailable: boolean }> {
  let phonemeDetailAvailable = Boolean(referenceText);
  let azureResponse = await postAudioToAzure(
    environment,
    wavAudioBytes,
    referenceText ? buildPronunciationAssessmentHeader(referenceText, true) : null,
  );
  if (referenceText && azureResponse.status === 400) {
    phonemeDetailAvailable = false;
    azureResponse = await postAudioToAzure(environment, wavAudioBytes, buildPronunciationAssessmentHeader(referenceText, false));
  }
  if (!azureResponse.ok) {
    const azureErrorText = (await azureResponse.text()).slice(0, 500);
    throw new AzureSpeechError(`Azure Speech HTTP ${azureResponse.status}: ${azureErrorText}`);
  }
  const azureResponseBody: unknown = await azureResponse.json();
  const simplifiedResult = simplifyAzureRecognitionResponse(azureResponseBody);
  if (!simplifiedResult.words.some((assessedWord) => assessedWord.phonemes)) phonemeDetailAvailable = false;
  return { simplifiedResult, azureResponseBody, phonemeDetailAvailable };
}
