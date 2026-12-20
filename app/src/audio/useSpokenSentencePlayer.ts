import type { SpokenSentence } from '@franzoesisch/content-schema';
import { useCallback } from 'react';
import { useContent } from '../content/ContentContext';
import { useDebugLog } from '../debug/debugLog';
import { useDifficultyBehavior, useLessonListeningSpeed } from '../difficulty/LessonDifficultyContext';
import { chooseSentenceAudio, listeningSpeedForPlayback } from '../difficulty/playbackSpeed';
import { useSettings } from '../settings/SettingsContext';
import { playContentAudio, type PlaybackReport, type SpeechSpeed } from './audioPlayback';
import { deviceFallbackTextFor } from './deviceFallbackText';

/**
 * Plays the prepared MP3 of a sentence from the downloaded content (device voice if it is missing).
 * ▶ follows the lesson's «Hörtempo» and difficulty (playbackSpeed.ts, at least ×0.8); 🐢 is always the
 * slow file as recorded.
 */
export function useSpokenSentencePlayer() {
  const { resolveContentUri } = useContent();
  const { addDebugLogEntry } = useDebugLog();
  const difficultyBehavior = useDifficultyBehavior();
  const listeningSpeed = listeningSpeedForPlayback(useLessonListeningSpeed(), useSettings().appSettings.listeningSpeed);

  return useCallback(
    async (spokenSentence: SpokenSentence, speechSpeed: SpeechSpeed): Promise<PlaybackReport> => {
      const { audioPath, fileSpeed, playbackRate } = chooseSentenceAudio(spokenSentence.audio, speechSpeed, difficultyBehavior, listeningSpeed);
      const playbackReport = await playContentAudio(resolveContentUri(audioPath), deviceFallbackTextFor(spokenSentence), fileSpeed, playbackRate);
      if (playbackReport.audioSource !== 'contentFile') {
        addDebugLogEntry({
          cardName: 'Audio',
          usedMode: 'offline',
          latencyMilliseconds: 0,
          succeeded: false,
          rawResponseBody: { audioPath, ...playbackReport },
          errorText: playbackReport.fallbackReason,
        });
      }
      return playbackReport;
    },
    [addDebugLogEntry, difficultyBehavior, listeningSpeed, resolveContentUri],
  );
}
