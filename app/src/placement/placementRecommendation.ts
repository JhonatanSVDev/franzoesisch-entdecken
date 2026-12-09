/**
 * «Wo stehst du?» (PRD v7 3.3), pure logic: which items to show, how each answer counts, and the
 * recommended starting point. No mark is shown to the learner — only the recommendation.
 *
 * - Each item belongs to one level (A2, A2+, B1). An item counts on the first try; «Weiß ich nicht»
 *   counts as not solved; without internet the two spoken items are skipped (they do not count).
 * - A level is passed with two thirds of its counted items (2 of 3; 2 of 2 when one was skipped).
 * - B1 and A2+ passed → Episode 2 (first A2+ episode), Herausfordernd.
 *   A2+ or B1 passed    → Episode 2, Normal.
 *   only A2 passed      → Episode 1, Normal.
 *   nothing passed      → Episode 1, Entspannt.
 * - From A2+ on, Episode 1 is offered as optional warm-up («Aufwärmen»).
 */
import type { CefrLevel, PlacementItem, SeasonEpisode } from '@franzoesisch/content-schema';
import type { DifficultyMode, LearnerLevel } from '../persistence/settingsRepository';

export type PlacementItemOutcome = 'solved' | 'notSolved' | 'skipped';

export interface PlacementAnswer {
  itemId: string;
  level: CefrLevel;
  outcome: PlacementItemOutcome;
}

export interface PlacementRecommendation {
  estimatedLevel: LearnerLevel;
  /** null when no episode of that level is in the season list. */
  recommendedEpisodeId: string | null;
  difficultyMode: DifficultyMode;
  /** True when the recommended episode is announced but not published yet. */
  isRecommendedEpisodeComingSoon: boolean;
  passedLevels: CefrLevel[];
}

const PASS_FRACTION = 2 / 3;

/** Spoken items need the Worker (pronunciation and free answers): offline they are left out. */
export function selectPlacementItems(items: readonly PlacementItem[], isOnline: boolean): PlacementItem[] {
  return isOnline ? [...items] : items.filter((item) => item.type !== 'sprechen');
}

/** perfekt / fast count as solved, nochmalZusammen does not; anything else (offline verdicts) is not counted. */
export function outcomeOfSpeakingResult(resultType: string | null): PlacementItemOutcome {
  if (resultType === 'perfekt' || resultType === 'fast') return 'solved';
  if (resultType === 'nochmalZusammen') return 'notSolved';
  return 'skipped';
}

export function isLevelPassed(answers: readonly PlacementAnswer[], level: CefrLevel): boolean {
  const countedAnswers = answers.filter((answer) => answer.level === level && answer.outcome !== 'skipped');
  if (countedAnswers.length === 0) return false;
  const solvedCount = countedAnswers.filter((answer) => answer.outcome === 'solved').length;
  return solvedCount >= Math.ceil(countedAnswers.length * PASS_FRACTION);
}

function firstEpisodeOfLevel(seasonEpisodes: readonly SeasonEpisode[], level: CefrLevel): SeasonEpisode | null {
  return [...seasonEpisodes].sort((first, second) => first.order - second.order).find((seasonEpisode) => seasonEpisode.level === level) ?? null;
}

export function recommendStartingPoint(answers: readonly PlacementAnswer[], seasonEpisodes: readonly SeasonEpisode[]): PlacementRecommendation {
  const passedLevels = (['A2', 'A2+', 'B1'] as const).filter((level) => isLevelPassed(answers, level));
  const hasPassedA2Plus = passedLevels.includes('A2+');
  const hasPassedB1 = passedLevels.includes('B1');

  let estimatedLevel: LearnerLevel;
  let difficultyMode: DifficultyMode;
  if (hasPassedA2Plus && hasPassedB1) {
    estimatedLevel = 'B1';
    difficultyMode = 'challenging';
  } else if (hasPassedA2Plus || hasPassedB1) {
    estimatedLevel = 'A2+';
    difficultyMode = 'normal';
  } else if (passedLevels.includes('A2')) {
    estimatedLevel = 'A2';
    difficultyMode = 'normal';
  } else {
    estimatedLevel = 'A1-A2';
    difficultyMode = 'relaxed';
  }

  const recommendedEpisode = firstEpisodeOfLevel(seasonEpisodes, estimatedLevel === 'A2+' || estimatedLevel === 'B1' ? 'A2+' : 'A2');
  return {
    estimatedLevel,
    recommendedEpisodeId: recommendedEpisode?.episodeId ?? null,
    difficultyMode,
    isRecommendedEpisodeComingSoon: recommendedEpisode ? !recommendedEpisode.isPublished : false,
    passedLevels,
  };
}

/** Episode 1 as optional warm-up: always without a test result, and from A2+ on with one. */
export function isWarmUpOffered(learnerLevel: LearnerLevel | ''): boolean {
  return learnerLevel === '' || learnerLevel === 'A2+' || learnerLevel === 'B1';
}
