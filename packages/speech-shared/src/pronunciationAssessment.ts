/**
 * Azure AI Speech pronunciation assessment: request header and response parsing.
 * Shared by the Worker (learner attempts) and the content build (reference calibration).
 * REST "speech to text for short audio": https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short
 */
export class AzureRecognitionResponseError extends Error {}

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
  if (!isPlainObject(azureResponseBody)) throw new AzureRecognitionResponseError('Azure response is not an object');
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

