import type { PlaybackEnd } from '../audio/audioPlayback';
import { createWholeDialoguePlayback, type WholeDialogueSnapshot } from '../audio/wholeDialoguePlayback';

/** A fake audio device: each line plays until the test finishes it or stopAudio interrupts it. */
function createFakeDialogueAudio(lineCount: number) {
  const playedLines: number[] = [];
  const snapshots: WholeDialogueSnapshot[] = [];
  let finishCurrentLine: ((playbackEnd: PlaybackEnd) => void) | null = null;
  const settle = () => new Promise<void>((resolveSoon) => setTimeout(resolveSoon, 0));
  const playback = createWholeDialoguePlayback({
    lineCount,
    playLine: (lineIndex) => {
      playedLines.push(lineIndex);
      return new Promise<PlaybackEnd>((resolveLine) => {
        finishCurrentLine = resolveLine;
      });
    },
    stopAudio: () => {
      const interruptLine = finishCurrentLine;
      finishCurrentLine = null;
      interruptLine?.('interrupted');
    },
    onChange: (snapshot) => snapshots.push(snapshot),
  });
  return {
    playback,
    playedLines,
    snapshots,
    async finishLine() {
      const finishLine = finishCurrentLine;
      finishCurrentLine = null;
      finishLine?.('finished');
      await settle();
    },
    /** Another sound took over (e.g. a tap on a single line). */
    async interruptFromOutside() {
      const interruptLine = finishCurrentLine;
      finishCurrentLine = null;
      interruptLine?.('interrupted');
      await settle();
    },
    settle,
  };
}

describe('«Ganzen Dialog abspielen» (whole dialogue playback)', () => {
  it('plays every line in order and then is idle, marked as heard to the end', async () => {
    const fakeAudio = createFakeDialogueAudio(3);
    const finishedRun = fakeAudio.playback.start();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'playing', currentLineIndex: 0, hasPlayedToTheEnd: false });
    await fakeAudio.finishLine();
    expect(fakeAudio.playback.getSnapshot().currentLineIndex).toBe(1);
    await fakeAudio.finishLine();
    await fakeAudio.finishLine();
    await finishedRun;
    expect(fakeAudio.playedLines).toEqual([0, 1, 2]);
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'idle', currentLineIndex: null, hasPlayedToTheEnd: true });
  });

  it('pauses on the current line, stops the sound and continues from that line', async () => {
    const fakeAudio = createFakeDialogueAudio(4);
    void fakeAudio.playback.start();
    await fakeAudio.finishLine(); // line 0 done, line 1 playing
    fakeAudio.playback.pause();
    await fakeAudio.settle();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'paused', currentLineIndex: 1, hasPlayedToTheEnd: false });
    expect(fakeAudio.playedLines).toEqual([0, 1]); // nothing new starts while paused

    const resumedRun = fakeAudio.playback.resume();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'playing', currentLineIndex: 1, hasPlayedToTheEnd: false });
    await fakeAudio.finishLine();
    await fakeAudio.finishLine();
    await fakeAudio.finishLine();
    await resumedRun;
    expect(fakeAudio.playedLines).toEqual([0, 1, 1, 2, 3]); // the paused line starts again from its beginning
    expect(fakeAudio.playback.getSnapshot().hasPlayedToTheEnd).toBe(true);
  });

  it('can pause and continue several times', async () => {
    const fakeAudio = createFakeDialogueAudio(2);
    void fakeAudio.playback.start();
    fakeAudio.playback.pause();
    void fakeAudio.playback.resume();
    fakeAudio.playback.pause();
    await fakeAudio.settle();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'paused', currentLineIndex: 0, hasPlayedToTheEnd: false });
    void fakeAudio.playback.resume();
    await fakeAudio.finishLine();
    await fakeAudio.finishLine();
    expect(fakeAudio.playedLines).toEqual([0, 0, 0, 1]);
    expect(fakeAudio.playback.getSnapshot().status).toBe('idle');
  });

  it('stops completely: nothing to continue afterwards', async () => {
    const fakeAudio = createFakeDialogueAudio(3);
    void fakeAudio.playback.start();
    await fakeAudio.finishLine();
    fakeAudio.playback.stop();
    await fakeAudio.settle();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'idle', currentLineIndex: null, hasPlayedToTheEnd: false });
    await fakeAudio.playback.resume();
    expect(fakeAudio.playedLines).toEqual([0, 1]);
  });

  it('ends the run when another sound interrupts a line (e.g. a tap on a single line)', async () => {
    const fakeAudio = createFakeDialogueAudio(3);
    void fakeAudio.playback.start();
    await fakeAudio.interruptFromOutside();
    expect(fakeAudio.playback.getSnapshot()).toEqual({ status: 'idle', currentLineIndex: null, hasPlayedToTheEnd: false });
    expect(fakeAudio.playedLines).toEqual([0]);
  });

  it('ignores pause and resume when nothing is playing, and an empty dialogue', async () => {
    const fakeAudio = createFakeDialogueAudio(0);
    fakeAudio.playback.pause();
    await fakeAudio.playback.resume();
    await fakeAudio.playback.start();
    expect(fakeAudio.playedLines).toEqual([]);
    expect(fakeAudio.snapshots).toEqual([]);
  });
});
