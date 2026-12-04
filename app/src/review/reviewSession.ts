/**
 * Today's review session: which cards, in which order, with which exercise type. Pure, so the
 * whole planning can be tested without a phone.
 */
import type { ReviewItem } from '@franzoesisch/content-schema';
import { chooseExerciseType, selectDailyReviewQueue, type CalendarDay, type LeitnerItemState, type ReviewExerciseType, type ReviewOutcome } from './leitner';
import { availableExerciseTypes, type ChoicePools, type LocatedReviewItem } from './reviewContent';

export interface ReviewCard {
  itemState: LeitnerItemState;
  reviewItem: ReviewItem;
  exerciseType: ReviewExerciseType;
}

export interface ReviewSessionPlanInput {
  itemStates: readonly LeitnerItemState[];
  reviewItemsById: ReadonlyMap<string, LocatedReviewItem>;
  choicePools: ChoicePools;
  today: CalendarDay;
  reviewsDoneToday: number;
  dailyLimit: number;
  randomNumber: () => number;
}

/** Items whose content disappeared (a lesson was changed) are left out until it comes back. */
export function planReviewSession(planInput: ReviewSessionPlanInput): ReviewCard[] {
  const itemStatesWithContent = planInput.itemStates.filter((itemState) => planInput.reviewItemsById.has(itemState.itemId));
  const queue = selectDailyReviewQueue(itemStatesWithContent, planInput.today, planInput.reviewsDoneToday, planInput.dailyLimit);
  const reviewCards: ReviewCard[] = [];
  let previousType: ReviewExerciseType | null = null;
  for (const itemState of queue) {
    const reviewItem = planInput.reviewItemsById.get(itemState.itemId)!.reviewItem;
    const exerciseType = chooseExerciseType(itemState, availableExerciseTypes(reviewItem, planInput.choicePools), previousType, planInput.randomNumber);
    reviewCards.push({ itemState, reviewItem, exerciseType });
    previousType = exerciseType;
  }
  return reviewCards;
}

/** Choices: the first pick decides — right at once counts, a wrong first pick does not. */
export function outcomeOfChoice(isFirstPickCorrect: boolean): ReviewOutcome {
  return isFirstPickCorrect ? 'correct' : 'incorrect';
}

export interface SpeakingReviewProgress {
  /** At least one attempt was right (perfekt or fast). */
  wasSaidCorrectly: boolean;
  /** Judged attempts before the first right one. */
  attemptsBeforeSuccess: number;
  usedHint: boolean;
  usedSolution: boolean;
}

export const EMPTY_SPEAKING_REVIEW_PROGRESS: SpeakingReviewProgress = { wasSaidCorrectly: false, attemptsBeforeSuccess: 0, usedHint: false, usedSolution: false };

export function recordSpeakingReviewAttempt(progress: SpeakingReviewProgress, wasCorrect: boolean): SpeakingReviewProgress {
  if (progress.wasSaidCorrectly) return progress;
  return wasCorrect ? { ...progress, wasSaidCorrectly: true } : { ...progress, attemptsBeforeSuccess: progress.attemptsBeforeSuccess + 1 };
}

/**
 * Said right at the first try without help → correct; right after a hint, a retry or after looking
 * at the solution → with hint (same box); never right → incorrect.
 */
export function outcomeOfSpeaking(progress: SpeakingReviewProgress): ReviewOutcome {
  if (!progress.wasSaidCorrectly) return 'incorrect';
  if (progress.attemptsBeforeSuccess === 0 && !progress.usedHint && !progress.usedSolution) return 'correct';
  return 'withHint';
}

/** "Je viens de…" → "Je viens …": the first word(s) as a gentle hint, never the whole answer. */
export function firstWordsHint(frenchText: string): string {
  const words = frenchText.replace(/[.!?…]+$/u, '').split(/\s+/).filter(Boolean);
  if (words.length <= 1) return `${(words[0] ?? '').slice(0, 2)}`;
  return words.slice(0, Math.max(1, Math.floor(words.length / 3))).join(' ');
}
