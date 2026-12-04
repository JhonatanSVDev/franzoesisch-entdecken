import type { SpokenSentence } from '@franzoesisch/content-schema';
import { useCallback } from 'react';
import { useContent } from '../content/ContentContext';
import { useDebugLog } from '../debug/debugLog';
import { playContentAudio, type PlaybackReport, type SpeechSpeed } from './audioPlayback';

/** Plays the prepared MP3 of a sentence from the downloaded content (device voice if it is missing). */
export function useSpokenSentencePlayer() {
  const { resolveContentUri } = useContent();
  const { addDebugLogEntry } = useDebugLog();

  return useCallback(
    async (spokenSentence: SpokenSentence, speechSpeed: SpeechSpeed): Promise<PlaybackReport> => {
      const audioPath = speechSpeed === 'slow' ? spokenSentence.audio.slow : spokenSentence.audio.normal;
      const playbackReport = await playContentAudio(resolveContentUri(audioPath), spokenSentence.sentence.cleanText, speechSpeed);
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
    [addDebugLogEntry, resolveContentUri],
  );
}
