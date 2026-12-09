/**
 * Difficulty modes (PRD v7 §3.3). Pure rules, no React: what each mode changes in a lesson, and the
 * soft auto-adjust proposal after two lessons in a row.
 *
 * | Mode           | Audio                      | Translation | Speaking / writing                                   |
 * | Entspannt      | slower (normal file × 0.9) | visible     | hints and examples open, help blocks                 |
 * | Normal         | normal file (−10 %)        | setting     | as in the script                                     |
 * | Herausfordernd | natural file (0 %)         | hidden      | no suggested answer, longer answers, extra question  |
 */
import type { ComprehensionQuestion, SentenceAudio } from '@franzoesisch/content-schema';
import type { DifficultyMode } from '../persistence/settingsRepository';

export type { DifficultyMode };

export const DIFFICULTY_MODES: readonly DifficultyMode[] = ['relaxed', 'normal', 'challenging'];

export type TranslationDefault = 'visible' | 'fromSettings' | 'hidden';

export interface DifficultyBehavior {
  /** Which prepared file the main («normal») listen button plays; «langsam» always plays the slow file. */
  mainAudioFile: 'normal' | 'natural';
  /** Extra playback rate on top of «Hörtempo» for the main button (Entspannt slows it a little more). */
  mainAudioRateFactor: number;
  translationDefault: TranslationDefault;
  /** Katrins Satz hint and the Freie Antwort example are already open. */
  areHintsOpenByDefault: boolean;
  /** No hint/example buttons, no Schreiben help blocks and no model answer before checking. */
  areSuggestedAnswersHidden: boolean;
  showsChallengeOnlyQuestions: boolean;
}

export const DIFFICULTY_BEHAVIOR: Record<DifficultyMode, DifficultyBehavior> = {
  relaxed: {
    mainAudioFile: 'normal',
    mainAudioRateFactor: 0.9,
    translationDefault: 'visible',
    areHintsOpenByDefault: true,
    areSuggestedAnswersHidden: false,
    showsChallengeOnlyQuestions: false,
  },
  normal: {
    mainAudioFile: 'normal',
    mainAudioRateFactor: 1,
    translationDefault: 'fromSettings',
    areHintsOpenByDefault: false,
    areSuggestedAnswersHidden: false,
    showsChallengeOnlyQuestions: false,
  },
  challenging: {
    mainAudioFile: 'natural',
    mainAudioRateFactor: 1,
    translationDefault: 'hidden',
    areHintsOpenByDefault: false,
    areSuggestedAnswersHidden: true,
    showsChallengeOnlyQuestions: true,
  },
};

/** Outside a lesson (review, challenges, level test) everything behaves like «Normal». */
export function behaviorOf(difficultyMode: DifficultyMode | null): DifficultyBehavior {
  return DIFFICULTY_BEHAVIOR[difficultyMode ?? 'normal'];
}

export type RequestedSpeed = 'normal' | 'slow';

export interface ChosenAudio {
  audioPath: string;
  /** The speed of the chosen file (for the device-voice fallback). */
  fileSpeed: keyof SentenceAudio;
  rateFactor: number;
}

export function chooseSentenceAudio(sentenceAudio: SentenceAudio, requestedSpeed: RequestedSpeed, behavior: DifficultyBehavior): ChosenAudio {
  if (requestedSpeed === 'slow') return { audioPath: sentenceAudio.slow, fileSpeed: 'slow', rateFactor: 1 };
  const fileSpeed = behavior.mainAudioFile;
  return { audioPath: sentenceAudio[fileSpeed], fileSpeed, rateFactor: behavior.mainAudioRateFactor };
}

export function initialTranslationVisibility(behavior: DifficultyBehavior, showTranslationByDefault: boolean): boolean {
  if (behavior.translationDefault === 'visible') return true;
  if (behavior.translationDefault === 'hidden') return false;
  return showTranslationByDefault;
}

/** The extra «Herausfordernd» questions only appear in that mode. */
export function questionsForDifficulty<Question extends Pick<ComprehensionQuestion, 'challengeOnly'>>(
  questions: readonly Question[],
  behavior: DifficultyBehavior,
): Question[] {
  return questions.filter((question) => behavior.showsChallengeOnlyQuestions || !question.challengeOnly);
}

// ——— Soft auto-adjust (PRD v7 §3.3) ———

export interface FinishedLessonRun {
  difficultyMode: DifficultyMode;
  finishedAt: string;
  scoredItemCount: number;
  firstTryCorrectCount: number;
}

/** A run counts only with enough scored items: two questions are no basis for a proposal. */
export const MINIMUM_SCORED_ITEMS_PER_RUN = 4;
export const PROPOSE_HARDER_FROM_SHARE = 0.9;
export const PROPOSE_EASIER_BELOW_SHARE = 0.5;
export const RUNS_IN_A_ROW_FOR_PROPOSAL = 2;

export interface DifficultyProposal {
  proposedMode: DifficultyMode;
  direction: 'harder' | 'easier';
}

function stepFrom(difficultyMode: DifficultyMode, direction: DifficultyProposal['direction']): DifficultyMode | null {
  const modeIndex = DIFFICULTY_MODES.indexOf(difficultyMode) + (direction === 'harder' ? 1 : -1);
  return DIFFICULTY_MODES[modeIndex] ?? null;
}

/**
 * Looks at the last two counted runs since the last answered proposal (or since the default was
 * changed): both in the same mode and both ≥ 90 % first-try correct → one step harder; both < 50 %
 * → one step easier. Never proposes the mode that is already the default.
 */
export function suggestDifficultyChange(
  finishedRuns: readonly FinishedLessonRun[],
  defaultMode: DifficultyMode,
  countRunsFinishedAfter: string | null,
): DifficultyProposal | null {
  const countedRuns = finishedRuns
    .filter((lessonRun) => lessonRun.scoredItemCount >= MINIMUM_SCORED_ITEMS_PER_RUN)
    .filter((lessonRun) => countRunsFinishedAfter === null || lessonRun.finishedAt > countRunsFinishedAfter)
    .slice()
    .sort((firstRun, secondRun) => firstRun.finishedAt.localeCompare(secondRun.finishedAt));
  const latestRuns = countedRuns.slice(-RUNS_IN_A_ROW_FOR_PROPOSAL);
  const runMode = latestRuns[0]?.difficultyMode;
  if (!runMode || latestRuns.length < RUNS_IN_A_ROW_FOR_PROPOSAL) return null;
  if (!latestRuns.every((lessonRun) => lessonRun.difficultyMode === runMode)) return null;

  const shares = latestRuns.map((lessonRun) => lessonRun.firstTryCorrectCount / lessonRun.scoredItemCount);
  const direction: DifficultyProposal['direction'] | null = shares.every((share) => share >= PROPOSE_HARDER_FROM_SHARE)
    ? 'harder'
    : shares.every((share) => share < PROPOSE_EASIER_BELOW_SHARE)
      ? 'easier'
      : null;
  if (!direction) return null;
  const proposedMode = stepFrom(runMode, direction);
  if (!proposedMode || proposedMode === defaultMode) return null;
  return { proposedMode, direction };
}
