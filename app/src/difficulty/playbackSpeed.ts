/**
 * One listening speed (PRD v7 §3.3). Pure rules, no React.
 *
 * - Settings → «Hörtempo» is the default for new lessons (and the speed outside lessons).
 * - A lesson keeps the «Hörtempo» it started with; its difficulty mode adjusts ▶ from there:
 *   Entspannt a little slower, Herausfordernd the natural-speed file. What she chooses in the lesson
 *   only applies to that lesson.
 * - ▶ never goes below ×0.8: «Langsam» in the settings plus «Entspannt» do not slow down twice.
 * - 🐢 is always the prepared slow file at its own speed, whatever the settings say.
 *
 * The playback rate keeps the pitch of the voice (expo-audio preservesPitch, see audioPlayback).
 */
import type { SentenceAudio } from '@franzoesisch/content-schema';
import type { ListeningSpeed } from '../persistence/settingsRepository';
import type { DifficultyBehavior } from './difficultyRules';

export const LISTENING_SPEED_FACTOR: Record<ListeningSpeed, number> = { normal: 1, etwasLangsamer: 0.9, langsam: 0.8 };

/** ▶ is never slower than this, whatever «Hörtempo» and the lesson mode add up to. */
export const MINIMUM_MAIN_PLAYBACK_RATE = 0.8;

/** 🐢 plays the slow file as it was recorded. */
export const SLOW_PLAYBACK_RATE = 1;

export type RequestedSpeed = 'normal' | 'slow';

/** In a lesson: the «Hörtempo» it started with; outside a lesson (lessonListeningSpeed null): the setting. */
export function listeningSpeedForPlayback(lessonListeningSpeed: ListeningSpeed | null, settingsListeningSpeed: ListeningSpeed): ListeningSpeed {
  return lessonListeningSpeed ?? settingsListeningSpeed;
}

/** Rate of the main ▶ button: «Hörtempo» × the lesson mode, at least ×0.8. */
export function mainPlaybackRate(listeningSpeed: ListeningSpeed, behavior: DifficultyBehavior): number {
  const combinedRate = LISTENING_SPEED_FACTOR[listeningSpeed] * behavior.mainAudioRateFactor;
  return Math.max(MINIMUM_MAIN_PLAYBACK_RATE, Math.round(combinedRate * 1000) / 1000);
}

export interface ChosenAudio {
  audioPath: string;
  /** The speed of the chosen file (for the device-voice fallback). */
  fileSpeed: keyof SentenceAudio;
  playbackRate: number;
}

export function chooseSentenceAudio(
  sentenceAudio: SentenceAudio,
  requestedSpeed: RequestedSpeed,
  behavior: DifficultyBehavior,
  listeningSpeed: ListeningSpeed,
): ChosenAudio {
  if (requestedSpeed === 'slow') return { audioPath: sentenceAudio.slow, fileSpeed: 'slow', playbackRate: SLOW_PLAYBACK_RATE };
  const fileSpeed = behavior.mainAudioFile;
  return { audioPath: sentenceAudio[fileSpeed], fileSpeed, playbackRate: mainPlaybackRate(listeningSpeed, behavior) };
}
