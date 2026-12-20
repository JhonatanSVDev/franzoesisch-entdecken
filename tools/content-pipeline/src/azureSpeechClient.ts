/**
 * Azure Speech from the build machine: neural TTS (mp3 for the app, WAV for calibration), the voice
 * list, and pronunciation assessment of the reference audio. The free tier (F0) allows about
 * 20 requests per minute, so requests are spaced out and 429/5xx answers are retried with backoff.
 */
import {
  AZURE_OUTPUT_FORMATS,
  buildPronunciationAssessmentHeader,
  buildSpeechSsml,
  buildSpellingSsml,
  type SpellingStyle,
  simplifyAzureRecognitionResponse,
  type SpeechAudioFormat,
  type SpeechRecognitionResult,
  type SpeechSpeed,
} from '@franzoesisch/speech-shared';
import type { AzureCredentials } from './pipelineEnvironment';

/** What the build needs from a speech service — a fake implements it in tests. */
export interface SpeechService {
  /** spellingStyle set = cleanText is one word to spell out letter by letter; voicePitch = the speaker's own pitch («+12%»). */
  synthesize(
    cleanText: string,
    voiceName: string,
    speed: SpeechSpeed,
    audioFormat: SpeechAudioFormat,
    spellingStyle?: SpellingStyle,
    voicePitch?: string,
  ): Promise<Uint8Array>;
  listFrenchVoiceNames(): Promise<string[]>;
  assessPronunciation(wavAudio: Uint8Array, referenceText: string): Promise<SpeechRecognitionResult>;
}

export class AzureRequestError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
  }
}

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const MAXIMUM_ATTEMPTS = 6;

export interface AzureSpeechClientOptions {
  minimumMillisecondsBetweenRequests?: number;
  fetchFunction?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
}

const defaultSleep = (milliseconds: number) => new Promise<void>((resolveSleep) => setTimeout(resolveSleep, milliseconds));

export class AzureSpeechClient implements SpeechService {
  private readonly minimumMillisecondsBetweenRequests: number;
  private readonly fetchFunction: typeof fetch;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private lastRequestStartedAt = 0;

  constructor(
    private readonly credentials: AzureCredentials,
    options: AzureSpeechClientOptions = {},
  ) {
    this.minimumMillisecondsBetweenRequests = options.minimumMillisecondsBetweenRequests ?? 3200;
    this.fetchFunction = options.fetchFunction ?? fetch;
    this.sleep = options.sleep ?? defaultSleep;
  }

  private ttsBaseUrl(): string {
    const customEndpoint = this.credentials.customEndpoint?.replace(/\/+$/, '');
    return customEndpoint ? `${customEndpoint}/tts/cognitiveservices` : `https://${this.credentials.region}.tts.speech.microsoft.com/cognitiveservices`;
  }

  private recognitionUrl(): string {
    const recognitionPath = '/speech/recognition/conversation/cognitiveservices/v1?language=fr-FR&format=detailed&profanity=raw';
    const customEndpoint = this.credentials.customEndpoint?.replace(/\/+$/, '');
    return customEndpoint ? `${customEndpoint}/stt${recognitionPath}` : `https://${this.credentials.region}.stt.speech.microsoft.com${recognitionPath}`;
  }

  /** Spaced out and retried; the error message never contains the key. */
  private async requestWithRetry(requestUrl: string, requestInit: RequestInit, description: string): Promise<Response> {
    for (let attemptNumber = 1; ; attemptNumber += 1) {
      const waitMilliseconds = this.lastRequestStartedAt + this.minimumMillisecondsBetweenRequests - Date.now();
      if (waitMilliseconds > 0) await this.sleep(waitMilliseconds);
      this.lastRequestStartedAt = Date.now();
      const azureResponse = await this.fetchFunction(requestUrl, requestInit);
      if (azureResponse.ok) return azureResponse;
      if (!RETRYABLE_STATUS_CODES.has(azureResponse.status) || attemptNumber >= MAXIMUM_ATTEMPTS) {
        const errorText = (await azureResponse.text()).slice(0, 300);
        throw new AzureRequestError(`${description}: Azure HTTP ${azureResponse.status} ${errorText}`, azureResponse.status);
      }
      const retryAfterSeconds = Number.parseInt(azureResponse.headers.get('Retry-After') ?? '', 10);
      const backoffMilliseconds = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds * 1000 : 2000 * 2 ** (attemptNumber - 1);
      await this.sleep(backoffMilliseconds);
    }
  }

  async synthesize(
    cleanText: string,
    voiceName: string,
    speed: SpeechSpeed,
    audioFormat: SpeechAudioFormat,
    spellingStyle?: SpellingStyle,
    voicePitch?: string,
  ): Promise<Uint8Array> {
    const azureResponse = await this.requestWithRetry(
      `${this.ttsBaseUrl()}/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': AZURE_OUTPUT_FORMATS[audioFormat].azureFormat,
          'User-Agent': 'franzoesisch-entdecken-content-build',
        },
        body: spellingStyle ? buildSpellingSsml(cleanText, voiceName, speed, spellingStyle, voicePitch) : buildSpeechSsml(cleanText, voiceName, speed, voicePitch),
      },
      `TTS «${cleanText.slice(0, 40)}»`,
    );
    return new Uint8Array(await azureResponse.arrayBuffer());
  }

  async listFrenchVoiceNames(): Promise<string[]> {
    const azureResponse = await this.requestWithRetry(
      `${this.ttsBaseUrl()}/voices/list`,
      { headers: { 'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey } },
      'voice list',
    );
    const allVoices = (await azureResponse.json()) as { ShortName?: string; Locale?: string }[];
    return allVoices.filter((voice) => voice.Locale === 'fr-FR' && voice.ShortName).map((voice) => voice.ShortName as string);
  }

  async assessPronunciation(wavAudio: Uint8Array, referenceText: string): Promise<SpeechRecognitionResult> {
    const azureResponse = await this.requestWithRetry(
      this.recognitionUrl(),
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.credentials.subscriptionKey,
          'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
          Accept: 'application/json',
          'Pronunciation-Assessment': buildPronunciationAssessmentHeader(referenceText, false),
        },
        body: new Uint8Array(wavAudio) as Uint8Array<ArrayBuffer>,
      },
      `pronunciation assessment «${referenceText.slice(0, 40)}»`,
    );
    return simplifyAzureRecognitionResponse(await azureResponse.json());
  }
}
