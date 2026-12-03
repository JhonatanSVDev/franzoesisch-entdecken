/**
 * Azure AI Speech neural text-to-speech (REST), same key/region as recognition.
 * POST https://{region}.tts.speech.microsoft.com/cognitiveservices/v1
 * Headers: Ocp-Apim-Subscription-Key, Content-Type application/ssml+xml, X-Microsoft-OutputFormat, User-Agent.
 * Results are cached in R2 (bucket francais-entdecken-content) under sha256(voice|speed|format|text):
 * the same sentence is synthesized once and then served for free.
 */
import { ClientRequestError } from './httpResponses';
import type { WorkerEnvironment } from './workerEnvironment';

export type SpeechSpeed = 'normal' | 'slow';
export type SpeechAudioFormat = 'mp3' | 'wav';

export const SPEECH_RATE_BY_SPEED: Record<SpeechSpeed, string> = { normal: '-10%', slow: '-30%' };

/** mp3 for playback; 16 kHz/16-bit/mono WAV for calibration (exactly what pronunciation assessment accepts). */
const AZURE_OUTPUT_FORMATS: Record<SpeechAudioFormat, { azureFormat: string; contentType: string }> = {
  mp3: { azureFormat: 'audio-24khz-48kbitrate-mono-mp3', contentType: 'audio/mpeg' },
  wav: { azureFormat: 'riff-16khz-16bit-mono-pcm', contentType: 'audio/wav' },
};

export const DEFAULT_CHARACTER_VOICES = {
  claire: 'fr-FR-DeniseNeural',
  narrator: 'fr-FR-HenriNeural',
} as const;
export type SpeakingCharacter = keyof typeof DEFAULT_CHARACTER_VOICES;

const MAXIMUM_TTS_TEXT_CHARACTERS = 400;
const AZURE_VOICE_NAME_PATTERN = /^fr-FR-[A-Za-z]+Neural$/;
const PAUSE_BETWEEN_SENTENCES = '<break time="350ms"/>';

export class AzureTextToSpeechError extends Error {}

export interface TextToSpeechRequest {
  text: string;
  voiceName: string;
  speed: SpeechSpeed;
  audioFormat: SpeechAudioFormat;
}

export function escapeForSsml(plainText: string): string {
  return plainText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Slower prosody for a learner, and a short pause between sentences. */
export function buildSpeechSsml(text: string, voiceName: string, speed: SpeechSpeed): string {
  const sentences = text
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .filter((sentence) => sentence.length > 0)
    .map(escapeForSsml);
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-FR">` +
    `<voice name="${voiceName}"><prosody rate="${SPEECH_RATE_BY_SPEED[speed]}">` +
    sentences.join(PAUSE_BETWEEN_SENTENCES) +
    `</prosody></voice></speak>`
  );
}

/**
 * Accepts a character key ("claire", "narrator") resolved through TTS_VOICE_* variables, or an
 * explicit fr-FR neural voice name (useful to compare voices during the spike).
 */
export function resolveVoiceName(requestedVoice: string | undefined, environment: Pick<WorkerEnvironment, 'TTS_VOICE_CLAIRE' | 'TTS_VOICE_NARRATOR'>): string {
  const voiceRequest = (requestedVoice ?? 'narrator').trim();
  if (voiceRequest === 'claire') return environment.TTS_VOICE_CLAIRE || DEFAULT_CHARACTER_VOICES.claire;
  if (voiceRequest === 'narrator') return environment.TTS_VOICE_NARRATOR || DEFAULT_CHARACTER_VOICES.narrator;
  if (AZURE_VOICE_NAME_PATTERN.test(voiceRequest)) return voiceRequest;
  throw new ClientRequestError(400, 'invalid_voice', 'voice must be "claire", "narrator" or a fr-FR-…Neural name');
}

export function parseTextToSpeechRequest(requestBody: unknown, environment: Pick<WorkerEnvironment, 'TTS_VOICE_CLAIRE' | 'TTS_VOICE_NARRATOR'>): TextToSpeechRequest {
  if (typeof requestBody !== 'object' || requestBody === null) throw new ClientRequestError(400, 'invalid_body', 'JSON object expected');
  const bodyFields = requestBody as Record<string, unknown>;
  const text = typeof bodyFields.text === 'string' ? bodyFields.text.trim() : '';
  if (text === '') throw new ClientRequestError(400, 'missing_text', 'text is required');
  if (text.length > MAXIMUM_TTS_TEXT_CHARACTERS) {
    throw new ClientRequestError(400, 'text_too_long', `text must be at most ${MAXIMUM_TTS_TEXT_CHARACTERS} characters`);
  }
  return {
    text,
    voiceName: resolveVoiceName(typeof bodyFields.voice === 'string' ? bodyFields.voice : undefined, environment),
    speed: bodyFields.speed === 'slow' ? 'slow' : 'normal',
    audioFormat: bodyFields.format === 'wav' ? 'wav' : 'mp3',
  };
}

export async function buildSpeechCacheKey(speechRequest: TextToSpeechRequest): Promise<string> {
  const hashInput = new TextEncoder().encode([speechRequest.voiceName, speechRequest.speed, speechRequest.audioFormat, speechRequest.text].join('|'));
  const hashBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', hashInput));
  const hashHex = Array.from(hashBytes, (hashByte) => hashByte.toString(16).padStart(2, '0')).join('');
  return `tts/${hashHex}.${speechRequest.audioFormat}`;
}

export function getSpeechContentType(audioFormat: SpeechAudioFormat): string {
  return AZURE_OUTPUT_FORMATS[audioFormat].contentType;
}

function buildTextToSpeechBaseUrl(environment: Pick<WorkerEnvironment, 'AZURE_SPEECH_REGION' | 'AZURE_SPEECH_ENDPOINT'>): string {
  const customEndpoint = environment.AZURE_SPEECH_ENDPOINT?.trim().replace(/\/+$/, '');
  return customEndpoint ? `${customEndpoint}/tts/cognitiveservices` : `https://${environment.AZURE_SPEECH_REGION.trim()}.tts.speech.microsoft.com/cognitiveservices`;
}

export async function synthesizeFrenchSpeech(environment: WorkerEnvironment, speechRequest: TextToSpeechRequest): Promise<ArrayBuffer> {
  const azureResponse = await fetch(`${buildTextToSpeechBaseUrl(environment)}/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': environment.AZURE_SPEECH_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': AZURE_OUTPUT_FORMATS[speechRequest.audioFormat].azureFormat,
      'User-Agent': 'franzoesisch-entdecken-spike',
    },
    body: buildSpeechSsml(speechRequest.text, speechRequest.voiceName, speechRequest.speed),
  });
  if (!azureResponse.ok) {
    const azureErrorText = (await azureResponse.text()).slice(0, 300);
    throw new AzureTextToSpeechError(`Azure TTS HTTP ${azureResponse.status}: ${azureErrorText}`);
  }
  return azureResponse.arrayBuffer();
}

export interface FrenchVoiceDescription {
  shortName: string;
  gender: string;
  voiceType: string;
}

/** Lists the fr-FR voices this Azure resource offers (GET /tts-voices), to verify names before choosing. */
export async function listFrenchVoices(environment: WorkerEnvironment): Promise<FrenchVoiceDescription[]> {
  const azureResponse = await fetch(`${buildTextToSpeechBaseUrl(environment)}/voices/list`, {
    headers: { 'Ocp-Apim-Subscription-Key': environment.AZURE_SPEECH_KEY },
  });
  if (!azureResponse.ok) throw new AzureTextToSpeechError(`Azure voices HTTP ${azureResponse.status}`);
  const allVoices = (await azureResponse.json()) as { ShortName?: string; Locale?: string; Gender?: string; VoiceType?: string }[];
  return allVoices
    .filter((voice) => voice.Locale === 'fr-FR' && typeof voice.ShortName === 'string')
    .map((voice) => ({ shortName: voice.ShortName ?? '', gender: voice.Gender ?? '', voiceType: voice.VoiceType ?? '' }));
}
