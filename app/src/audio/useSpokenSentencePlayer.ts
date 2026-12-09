import type { SpokenSentence } from '@franzoesisch/content-schema';
import { useCallback } from 'react';
import { useContent } from '../content/ContentContext';
import { useDebugLog } from '../debug/debugLog';
import { chooseSentenceAudio } from '../difficulty/difficultyRules';
import { useDifficultyBehavior } from '../difficulty/LessonDifficultyContext';
import { playContentAudio, type PlaybackReport, type SpeechSpeed } from './audioPlayback';
import { deviceFallbackTextFor } from './deviceFallbackText';

/**
 * Plays the prepared MP3 of a sentence from the downloaded content (device voice if it is missing).
 * In a lesson the main button follows the difficulty: natural file in «Herausfordernd», a bit slower
 * in «Entspannt»; «langsam» is always the slow file.
 */
export function useSpokenSentencePlayer() {
  const { resolveContentUri } = useContent();
  const { addDebugLogEntry } = useDebugLog();
  const difficultyBehavior = useDifficultyBehavior();

  return useCallback(
    async (spokenSentence: SpokenSentence, speechSpeed: SpeechSpeed): Promise<PlaybackReport> => {
      const { audioPath, fileSpeed, rateFactor } = chooseSentenceAudio(spokenSentence.audio, speechSpeed, difficultyBehavior);
      const playbackReport = await playContentAudio(resolveContentUri(audioPath), deviceFallbackTextFor(spokenSentence), fileSpeed, rateFactor);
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
    [addDebugLogEntry, difficultyBehavior, resolveContentUri],
  );
}
