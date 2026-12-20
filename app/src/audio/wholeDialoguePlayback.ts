/**
 * «Ganzen Dialog abspielen» without React: plays the lines in order, can pause on a line and continue
 * from it (the paused line starts again from its beginning), and can be stopped. The audio itself is
 * injected, so the order, pause and continue rules are tested without a device.
 */
import type { PlaybackEnd } from './audioPlayback';

export type WholeDialogueStatus = 'idle' | 'playing' | 'paused';

export interface WholeDialogueSnapshot {
  status: WholeDialogueStatus;
  /** The line that is playing, or the line to continue from while paused; null when idle. */
  currentLineIndex: number | null;
  /** True once the whole dialogue was played to its last line at least once. */
  hasPlayedToTheEnd: boolean;
}

export interface WholeDialoguePlaybackOptions {
  lineCount: number;
  /** Plays one line and resolves when it ends or another sound interrupts it. */
  playLine: (lineIndex: number) => Promise<PlaybackEnd>;
  /** Stops whatever sound is playing right now. */
  stopAudio: () => void;
  onChange: (snapshot: WholeDialogueSnapshot) => void;
}

export interface WholeDialoguePlayback {
  start: () => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
  getSnapshot: () => WholeDialogueSnapshot;
}

export const IDLE_WHOLE_DIALOGUE: WholeDialogueSnapshot = { status: 'idle', currentLineIndex: null, hasPlayedToTheEnd: false };

export function createWholeDialoguePlayback(options: WholeDialoguePlaybackOptions): WholeDialoguePlayback {
  let snapshot: WholeDialogueSnapshot = IDLE_WHOLE_DIALOGUE;
  /** Increases on every start, resume, pause and stop: an older run sees it and ends quietly. */
  let runCounter = 0;

  function update(changes: Partial<WholeDialogueSnapshot>) {
    snapshot = { ...snapshot, ...changes };
    options.onChange(snapshot);
  }

  async function playFrom(firstLineIndex: number) {
    const thisRun = ++runCounter;
    for (let lineIndex = firstLineIndex; lineIndex < options.lineCount; lineIndex++) {
      update({ status: 'playing', currentLineIndex: lineIndex });
      const playbackEnd = await options.playLine(lineIndex);
      if (thisRun !== runCounter) return; // paused or stopped meanwhile: that call already set the state
      if (playbackEnd === 'interrupted') {
        // Another sound took over (e.g. she tapped a single line): the run ends, nothing to continue.
        runCounter++;
        update({ status: 'idle', currentLineIndex: null });
        return;
      }
    }
    runCounter++;
    update({ status: 'idle', currentLineIndex: null, hasPlayedToTheEnd: true });
  }

  return {
    start: () => (options.lineCount > 0 ? playFrom(0) : Promise.resolve()),
    pause() {
      if (snapshot.status !== 'playing') return;
      runCounter++;
      update({ status: 'paused' });
      options.stopAudio();
    },
    resume: () => (snapshot.status === 'paused' && snapshot.currentLineIndex !== null ? playFrom(snapshot.currentLineIndex) : Promise.resolve()),
    stop() {
      if (snapshot.status === 'idle') return;
      runCounter++;
      update({ status: 'idle', currentLineIndex: null });
      options.stopAudio();
    },
    getSnapshot: () => snapshot,
  };
}
