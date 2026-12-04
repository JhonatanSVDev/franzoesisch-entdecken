/**
 * Audio files are named by a hash of everything that changes the sound: rendering version,
 * voice, speed and the clean text. Same inputs → same file name → reused from cache and never re-uploaded.
 */
import { createHash } from 'node:crypto';
import type { SentenceAudio } from '@franzoesisch/content-schema';

export type SpeechSpeed = 'normal' | 'slow';

/** Bump when the SSML (rates, pauses) or the output format changes: every audio is regenerated. */
export const TTS_RENDERING_VERSION = 'azure-ssml-v1';

/** PRD 6.4: normal ≈ 90 % of native speed, slow ≈ 70 % (same values validated in the spike). */
export const SPEECH_RATE_BY_SPEED: Record<SpeechSpeed, string> = { normal: '-10%', slow: '-30%' };

export function audioPathFor(cleanText: string, voiceName: string, speed: SpeechSpeed): string {
  const audioHash = createHash('sha256').update([TTS_RENDERING_VERSION, voiceName, speed, cleanText].join('\n')).digest('hex');
  return `audio/${audioHash.slice(0, 32)}.mp3`;
}

export function sentenceAudioFor(cleanText: string, voiceName: string): SentenceAudio {
  return { normal: audioPathFor(cleanText, voiceName, 'normal'), slow: audioPathFor(cleanText, voiceName, 'slow') };
}
