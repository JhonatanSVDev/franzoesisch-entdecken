/**
 * Audio files are named by a hash of everything that changes the sound: rendering version,
 * voice, speed, the clean text and (only when present) spelling out and the phone effect.
 * Same inputs → same file name → reused from cache and never re-uploaded.
 */
import { createHash } from 'node:crypto';
import type { AudioEffect, SentenceAudio } from '@franzoesisch/content-schema';
import { TTS_RENDERING_VERSION, type SpeechSpeed } from '@franzoesisch/speech-shared';

export { SPEECH_RATE_BY_SPEED, TTS_RENDERING_VERSION, type SpeechSpeed } from '@franzoesisch/speech-shared';

/** How a sentence is rendered besides voice and speed (PRD v7.1: «Hör und tipp!», voice messages). */
export interface AudioRendering {
  spellOut?: true;
  audioEffect?: AudioEffect;
}

export function audioPathFor(cleanText: string, voiceName: string, speed: SpeechSpeed, audioRendering: AudioRendering = {}): string {
  // Plain sentences keep the hash they always had, so existing audio is never regenerated.
  const renderingParts = [audioRendering.spellOut ? 'spellOut' : null, audioRendering.audioEffect ? `effect:${audioRendering.audioEffect}` : null].filter(
    (renderingPart): renderingPart is string => renderingPart !== null,
  );
  const audioHash = createHash('sha256')
    .update([TTS_RENDERING_VERSION, voiceName, speed, cleanText, ...renderingParts].join('\n'))
    .digest('hex');
  return `audio/${audioHash.slice(0, 32)}.mp3`;
}

export function sentenceAudioFor(cleanText: string, voiceName: string, audioRendering: AudioRendering = {}): SentenceAudio {
  return {
    normal: audioPathFor(cleanText, voiceName, 'normal', audioRendering),
    slow: audioPathFor(cleanText, voiceName, 'slow', audioRendering),
    natural: audioPathFor(cleanText, voiceName, 'natural', audioRendering),
  };
}
