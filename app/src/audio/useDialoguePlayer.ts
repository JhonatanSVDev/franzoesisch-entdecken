/**
 * Plays a dialogue line by line (one MP3 per line, PRD 6.4): the whole conversation or one line,
 * normal or slow. Used by «Dialog» (with text) and «Hören zuerst» (without text).
 */
import type { DialogueLine } from '@franzoesisch/content-schema';
import { useEffect, useRef, useState } from 'react';
import { stopAllPlayback, type PlaybackEnd } from './audioPlayback';
import { useSpokenSentencePlayer } from './useSpokenSentencePlayer';

export type SpeechSpeed = 'normal' | 'slow';

export interface DialoguePlayer {
  playingLineIndex: number | null;
  isPlayingWholeDialogue: boolean;
  /** True once the whole dialogue was played to the end at least once. */
  hasHeardWholeDialogue: boolean;
  playLine: (lineIndex: number, speechSpeed: SpeechSpeed) => Promise<PlaybackEnd>;
  playWholeDialogue: (speechSpeed: SpeechSpeed) => Promise<void>;
  stopDialogue: () => void;
}

export function useDialoguePlayer(dialogueLines: readonly DialogueLine[]): DialoguePlayer {
  const playSpokenSentence = useSpokenSentencePlayer();
  const [playingLineIndex, setPlayingLineIndex] = useState<number | null>(null);
  const [isPlayingWholeDialogue, setIsPlayingWholeDialogue] = useState(false);
  const [hasHeardWholeDialogue, setHasHeardWholeDialogue] = useState(false);
  const wholeDialogueRunRef = useRef(0);

  useEffect(() => () => stopAllPlayback(), []);

  async function playLine(lineIndex: number, speechSpeed: SpeechSpeed): Promise<PlaybackEnd> {
    const dialogueLine = dialogueLines[lineIndex];
    if (!dialogueLine) return 'interrupted';
    setPlayingLineIndex(lineIndex);
    const playbackReport = await playSpokenSentence(dialogueLine.spoken, speechSpeed);
    setPlayingLineIndex((currentIndex) => (currentIndex === lineIndex ? null : currentIndex));
    return playbackReport.playbackEnd;
  }

  async function playWholeDialogue(speechSpeed: SpeechSpeed) {
    const thisRun = ++wholeDialogueRunRef.current;
    setIsPlayingWholeDialogue(true);
    let wasInterrupted = false;
    for (let lineIndex = 0; lineIndex < dialogueLines.length; lineIndex++) {
      const playbackEnd = await playLine(lineIndex, speechSpeed);
      if (playbackEnd === 'interrupted' || thisRun !== wholeDialogueRunRef.current) {
        wasInterrupted = true;
        break;
      }
    }
    if (thisRun === wholeDialogueRunRef.current) {
      setIsPlayingWholeDialogue(false);
      if (!wasInterrupted) setHasHeardWholeDialogue(true);
    }
  }

  function stopDialogue() {
    wholeDialogueRunRef.current++;
    stopAllPlayback();
    setIsPlayingWholeDialogue(false);
    setPlayingLineIndex(null);
  }

  return { playingLineIndex, isPlayingWholeDialogue, hasHeardWholeDialogue, playLine, playWholeDialogue, stopDialogue };
}
