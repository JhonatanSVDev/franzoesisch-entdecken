/**
 * Audio files are named by a hash of everything that changes the sound: rendering version,
 * voice, speed, the clean text and (only when present) spelling out, the phone effect and the speaker's pitch.
 * Same inputs → same file name → reused from cache and never re-uploaded.
 */
import { createHash } from 'node:crypto';
import { withoutEmoji, type AudioEffect, type SentenceAudio } from '@franzoesisch/content-schema';
import { TTS_RENDERING_VERSION, type SpeechSpeed } from '@franzoesisch/speech-shared';

export { SPEECH_RATE_BY_SPEED, TTS_RENDERING_VERSION, type SpeechSpeed } from '@franzoesisch/speech-shared';

/** How a sentence is rendered besides voice and speed (PRD v7.1: «Hör und tipp!», voice messages). */
export interface AudioRendering {
  spellOut?: true;
  audioEffect?: AudioEffect;
  /** The speaker's own pitch (characters.json), e.g. Noah «+12%». */
  voicePitch?: string;
}

/** What the voice reads: the clean text without emoji (they are only shown on screen). */
export function speechTextOf(cleanText: string): string {
  return withoutEmoji(cleanText);
}

export function audioPathFor(cleanText: string, voiceName: string, speed: SpeechSpeed, audioRendering: AudioRendering = {}): string {
  // Plain sentences keep the hash they always had, so existing audio is never regenerated.
  const renderingParts = [
    audioRendering.spellOut ? 'spellOut' : null,
    audioRendering.audioEffect ? `effect:${audioRendering.audioEffect}` : null,
    audioRendering.voicePitch ? `pitch:${audioRendering.voicePitch}` : null,
  ].filter(
    (renderingPart): renderingPart is string => renderingPart !== null,
  );
  const audioHash = createHash('sha256')
    .update([TTS_RENDERING_VERSION, voiceName, speed, speechTextOf(cleanText), ...renderingParts].join('\n'))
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
