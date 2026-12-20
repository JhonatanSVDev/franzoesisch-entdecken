/**
 * Plays a dialogue line by line (one MP3 per line, PRD 6.4): one line, or the whole conversation with
 * pause and continue (rules in wholeDialoguePlayback). Used by «Dialog» (with text) and «Hören zuerst»
 * (without text).
 */
import type { DialogueLine } from '@franzoesisch/content-schema';
import { useEffect, useRef, useState } from 'react';
import { stopAllPlayback, type PlaybackEnd } from './audioPlayback';
import { useSpokenSentencePlayer } from './useSpokenSentencePlayer';
import { createWholeDialoguePlayback, IDLE_WHOLE_DIALOGUE, type WholeDialoguePlayback, type WholeDialogueStatus } from './wholeDialoguePlayback';

export type SpeechSpeed = 'normal' | 'slow';

export interface DialoguePlayer {
  playingLineIndex: number | null;
  wholeDialogueStatus: WholeDialogueStatus;
  /** The line the whole dialogue continues from while paused (stays highlighted). */
  pausedLineIndex: number | null;
  isPlayingWholeDialogue: boolean;
  /** True once the whole dialogue was played to the end at least once. */
  hasHeardWholeDialogue: boolean;
  playLine: (lineIndex: number, speechSpeed: SpeechSpeed) => Promise<PlaybackEnd>;
  playWholeDialogue: (speechSpeed: SpeechSpeed) => Promise<void>;
  pauseWholeDialogue: () => void;
  resumeWholeDialogue: () => Promise<void>;
  stopDialogue: () => void;
}

export function useDialoguePlayer(dialogueLines: readonly DialogueLine[]): DialoguePlayer {
  const playSpokenSentence = useSpokenSentencePlayer();
  const [singleLineIndex, setSingleLineIndex] = useState<number | null>(null);
  const [wholeDialogue, setWholeDialogue] = useState(IDLE_WHOLE_DIALOGUE);
  const wholeDialogueSpeedRef = useRef<SpeechSpeed>('normal');
  // Read through refs inside the playback object, so it always plays the current lines and speed.
  const playSpokenSentenceRef = useRef(playSpokenSentence);
  const dialogueLinesRef = useRef(dialogueLines);
  useEffect(() => {
    playSpokenSentenceRef.current = playSpokenSentence;
    dialogueLinesRef.current = dialogueLines;
  }, [playSpokenSentence, dialogueLines]);

  // Created on the first tap (only event handlers and effects touch it, never the render).
  const wholeDialoguePlaybackRef = useRef<WholeDialoguePlayback | null>(null);
  function wholeDialoguePlayback(): WholeDialoguePlayback {
    wholeDialoguePlaybackRef.current ??= createWholeDialoguePlayback({
      get lineCount() {
        return dialogueLinesRef.current.length;
      },
      playLine: async (lineIndex) => {
        const dialogueLine = dialogueLinesRef.current[lineIndex];
        if (!dialogueLine) return 'interrupted';
        const playbackReport = await playSpokenSentenceRef.current(dialogueLine.spoken, wholeDialogueSpeedRef.current);
        return playbackReport.playbackEnd;
      },
      stopAudio: stopAllPlayback,
      onChange: setWholeDialogue,
    });
    return wholeDialoguePlaybackRef.current;
  }

  useEffect(
    () => () => {
      wholeDialoguePlaybackRef.current?.stop();
      stopAllPlayback();
    },
    [],
  );

  async function playLine(lineIndex: number, speechSpeed: SpeechSpeed): Promise<PlaybackEnd> {
    const dialogueLine = dialogueLines[lineIndex];
    if (!dialogueLine) return 'interrupted';
    wholeDialoguePlayback().stop();
    setSingleLineIndex(lineIndex);
    const playbackReport = await playSpokenSentence(dialogueLine.spoken, speechSpeed);
    setSingleLineIndex((currentIndex) => (currentIndex === lineIndex ? null : currentIndex));
    return playbackReport.playbackEnd;
  }

  function playWholeDialogue(speechSpeed: SpeechSpeed): Promise<void> {
    wholeDialoguePlayback().stop();
    setSingleLineIndex(null);
    wholeDialogueSpeedRef.current = speechSpeed;
    return wholeDialoguePlayback().start();
  }

  function stopDialogue() {
    wholeDialoguePlayback().stop();
    stopAllPlayback();
    setSingleLineIndex(null);
  }

  const isPlayingWholeDialogue = wholeDialogue.status === 'playing';
  return {
    playingLineIndex: isPlayingWholeDialogue ? wholeDialogue.currentLineIndex : singleLineIndex,
    wholeDialogueStatus: wholeDialogue.status,
    pausedLineIndex: wholeDialogue.status === 'paused' ? wholeDialogue.currentLineIndex : null,
    isPlayingWholeDialogue,
    hasHeardWholeDialogue: wholeDialogue.hasPlayedToTheEnd,
    playLine,
    playWholeDialogue,
    pauseWholeDialogue: () => wholeDialoguePlayback().pause(),
    resumeWholeDialogue: () => wholeDialoguePlayback().resume(),
    stopDialogue,
  };
}
