import { DIFFICULTY_BEHAVIOR, type DifficultyMode } from '../difficulty/difficultyRules';
import {
  chooseSentenceAudio,
  LISTENING_SPEED_FACTOR,
  listeningSpeedForPlayback,
  mainPlaybackRate,
  MINIMUM_MAIN_PLAYBACK_RATE,
  SLOW_PLAYBACK_RATE,
} from '../difficulty/playbackSpeed';
import type { ListeningSpeed } from '../persistence/settingsRepository';

const SENTENCE_AUDIO = { normal: 'audio/n.mp3', slow: 'audio/s.mp3', natural: 'audio/x.mp3' };
const ALL_LISTENING_SPEEDS: ListeningSpeed[] = ['normal', 'etwasLangsamer', 'langsam'];
const ALL_MODES: DifficultyMode[] = ['relaxed', 'normal', 'challenging'];

describe('one listening speed: «Hörtempo» and the lesson (PRD v7 §3.3)', () => {
  it('a lesson keeps the «Hörtempo» it started with; outside a lesson the setting applies', () => {
    // The lesson started with «Etwas langsamer», then she changed the setting to «Normal»: the lesson does not change.
    expect(listeningSpeedForPlayback('etwasLangsamer', 'normal')).toBe('etwasLangsamer');
    // The next lesson starts from the new setting; review and vocabulary (no lesson) use it right away.
    expect(listeningSpeedForPlayback(null, 'normal')).toBe('normal');
    expect(listeningSpeedForPlayback(null, 'langsam')).toBe('langsam');
  });

  it('the lesson mode adjusts ▶ starting from «Hörtempo»', () => {
    expect(mainPlaybackRate('normal', DIFFICULTY_BEHAVIOR.normal)).toBe(1);
    expect(mainPlaybackRate('normal', DIFFICULTY_BEHAVIOR.relaxed)).toBe(0.9);
    expect(mainPlaybackRate('etwasLangsamer', DIFFICULTY_BEHAVIOR.normal)).toBe(0.9);
    expect(mainPlaybackRate('etwasLangsamer', DIFFICULTY_BEHAVIOR.relaxed)).toBe(0.81);
    // Herausfordernd plays the natural-speed file at the «Hörtempo» rate.
    expect(chooseSentenceAudio(SENTENCE_AUDIO, 'normal', DIFFICULTY_BEHAVIOR.challenging, 'etwasLangsamer')).toEqual({
      audioPath: 'audio/x.mp3',
      fileSpeed: 'natural',
      playbackRate: 0.9,
    });
  });

  it('▶ never goes below ×0.8: «Langsam» plus «Entspannt» does not slow down twice', () => {
    expect(mainPlaybackRate('langsam', DIFFICULTY_BEHAVIOR.relaxed)).toBe(MINIMUM_MAIN_PLAYBACK_RATE);
    for (const listeningSpeed of ALL_LISTENING_SPEEDS) {
      for (const difficultyMode of ALL_MODES) {
        const playbackRate = mainPlaybackRate(listeningSpeed, DIFFICULTY_BEHAVIOR[difficultyMode]);
        expect(playbackRate).toBeGreaterThanOrEqual(0.8);
        expect(playbackRate).toBeLessThanOrEqual(LISTENING_SPEED_FACTOR[listeningSpeed]);
      }
    }
  });

  it('🐢 is always the slow file as recorded, with any setting and any mode', () => {
    for (const listeningSpeed of ALL_LISTENING_SPEEDS) {
      for (const difficultyMode of ALL_MODES) {
        expect(chooseSentenceAudio(SENTENCE_AUDIO, 'slow', DIFFICULTY_BEHAVIOR[difficultyMode], listeningSpeed)).toEqual({
          audioPath: 'audio/s.mp3',
          fileSpeed: 'slow',
          playbackRate: SLOW_PLAYBACK_RATE,
        });
      }
    }
    expect(SLOW_PLAYBACK_RATE).toBe(1);
  });

  it('plays the normal file in Normal and Entspannt and the natural file in Herausfordernd', () => {
    expect(chooseSentenceAudio(SENTENCE_AUDIO, 'normal', DIFFICULTY_BEHAVIOR.normal, 'normal').audioPath).toBe('audio/n.mp3');
    expect(chooseSentenceAudio(SENTENCE_AUDIO, 'normal', DIFFICULTY_BEHAVIOR.relaxed, 'normal').audioPath).toBe('audio/n.mp3');
    expect(chooseSentenceAudio(SENTENCE_AUDIO, 'normal', DIFFICULTY_BEHAVIOR.challenging, 'normal').audioPath).toBe('audio/x.mp3');
  });
});
