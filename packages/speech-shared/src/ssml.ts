/**
 * SSML for Azure neural TTS, shared by the Worker (/tts) and the content build, so both produce the
 * same audio. PRD 6.4: normal ≈ 90 % of native speed, slow ≈ 70 %, short pause between sentences.
 * PRD v7 §3.3: natural = 100 % (Herausfordernd).
 */
/** Bump when the SSML or output formats change: content:build then regenerates every audio file. */
export const TTS_RENDERING_VERSION = 'azure-ssml-v1';

export type SpeechSpeed = 'normal' | 'slow' | 'natural';
export type SpeechAudioFormat = 'mp3' | 'wav';

export const SPEECH_RATE_BY_SPEED: Record<SpeechSpeed, string> = { normal: '-10%', slow: '-30%', natural: '+0%' };

/** mp3 for playback; 16 kHz/16-bit/mono WAV for calibration (exactly what pronunciation assessment accepts). */
export const AZURE_OUTPUT_FORMATS: Record<SpeechAudioFormat, { azureFormat: string; contentType: string }> = {
  mp3: { azureFormat: 'audio-24khz-48kbitrate-mono-mp3', contentType: 'audio/mpeg' },
  wav: { azureFormat: 'riff-16khz-16bit-mono-pcm', contentType: 'audio/wav' },
};

export const AZURE_VOICE_NAME_PATTERN = /^fr-FR-[A-Za-z]+Neural$/;
export const PAUSE_BETWEEN_SENTENCES = '<break time="350ms"/>';

export function escapeForSsml(plainText: string): string {
  return plainText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * How a word is spelled out («Hör und tipp!», «Double V, E, B, E, R.»): Azure's say-as characters, or —
 * if Azure rejects that — each letter as its own short sentence with a pause.
 */
export type SpellingStyle = 'sayAsCharacters' | 'separateLetters';

export const PAUSE_BETWEEN_LETTERS = '<break time="300ms"/>';

/** The letters of a word, accents kept («Genève» → G E N È V E); spaces, hyphens and apostrophes dropped. */
export function lettersOf(word: string): string[] {
  return [...word.replace(/[^\p{L}]/gu, '')].map((letter) => letter.toUpperCase());
}

/**
 * A character's own pitch («-8%»): one Azure voice can sound like another person (Noah, a 6-year-old boy,
 * speaks with Eloise a little lower). Absent = the SSML stays exactly as before, so no audio changes.
 */
export const VOICE_PITCH_PATTERN = /^[+-]\d{1,2}%$/;

function prosodyOpeningTag(speed: SpeechSpeed, voicePitch?: string): string {
  if (voicePitch !== undefined && !VOICE_PITCH_PATTERN.test(voicePitch)) throw new Error(`voicePitch no válido: ${voicePitch}`);
  return voicePitch ? `<prosody rate="${SPEECH_RATE_BY_SPEED[speed]}" pitch="${voicePitch}">` : `<prosody rate="${SPEECH_RATE_BY_SPEED[speed]}">`;
}

export function buildSpellingSsml(word: string, voiceName: string, speed: SpeechSpeed, spellingStyle: SpellingStyle, voicePitch?: string): string {
  const spelledBody =
    spellingStyle === 'sayAsCharacters'
      ? `<say-as interpret-as="characters">${escapeForSsml(lettersOf(word).join(''))}</say-as>`
      : lettersOf(word).map(escapeForSsml).join(PAUSE_BETWEEN_LETTERS);
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-FR">` +
    `<voice name="${voiceName}">${prosodyOpeningTag(speed, voicePitch)}` +
    spelledBody +
    `</prosody></voice></speak>`
  );
}

/** Slower prosody for a learner, and a short pause between sentences. */
export function buildSpeechSsml(text: string, voiceName: string, speed: SpeechSpeed, voicePitch?: string): string {
  const sentences = text
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .filter((sentence) => sentence.length > 0)
    .map(escapeForSsml);
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-FR">` +
    `<voice name="${voiceName}">${prosodyOpeningTag(speed, voicePitch)}` +
    sentences.join(PAUSE_BETWEEN_SENTENCES) +
    `</prosody></voice></speak>`
  );
}

