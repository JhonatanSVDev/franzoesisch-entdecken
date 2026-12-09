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

// ——— «Noch eine Runde» (PRD v7 §4.12) ———

/** About two minutes of quick cards. */
export const EXTRA_ROUND_CARD_COUNT = 6;
const SPEAKING_EXERCISE_TYPES: readonly ReviewExerciseType[] = ['sayFromGerman', 'listenAndRepeat'];

export interface ExtraRoundPlanInput {
  itemStates: readonly LeitnerItemState[];
  reviewItemsById: ReadonlyMap<string, LocatedReviewItem>;
  choicePools: ChoicePools;
  /** The lesson just finished: its items come first. */
  lessonId: string;
  cardCount: number;
  randomNumber: () => number;
}

function shuffled<Item>(items: readonly Item[], randomNumber: () => number): Item[] {
  const shuffledItems = [...items];
  for (let index = shuffledItems.length - 1; index > 0; index--) {
    const swapIndex = Math.min(index, Math.floor(randomNumber() * (index + 1)));
    [shuffledItems[index], shuffledItems[swapIndex]] = [shuffledItems[swapIndex]!, shuffledItems[index]!];
  }
  return shuffledItems;
}

/**
 * Extra practice right after a lesson: the lesson's own items first, then the weakest other items
 * (lowest box). Only quick exercise types (no speaking), and the cards do not change the Leitner plan.
 */
export function planExtraRound(planInput: ExtraRoundPlanInput): ReviewCard[] {
  const itemStatesWithContent = planInput.itemStates.filter((itemState) => planInput.reviewItemsById.has(itemState.itemId));
  const lessonItems = shuffled(itemStatesWithContent.filter((itemState) => itemState.lessonId === planInput.lessonId), planInput.randomNumber);
  const otherItems = shuffled(itemStatesWithContent.filter((itemState) => itemState.lessonId !== planInput.lessonId), planInput.randomNumber).sort(
    (firstItem, secondItem) => firstItem.box - secondItem.box,
  );
  const reviewCards: ReviewCard[] = [];
  let previousType: ReviewExerciseType | null = null;
  for (const itemState of [...lessonItems, ...otherItems]) {
    if (reviewCards.length >= planInput.cardCount) break;
    const reviewItem = planInput.reviewItemsById.get(itemState.itemId)!.reviewItem;
    const quickTypes = availableExerciseTypes(reviewItem, planInput.choicePools).filter((exerciseType) => !SPEAKING_EXERCISE_TYPES.includes(exerciseType));
    if (quickTypes.length === 0) continue;
    // Box 1 rules keep the variety; the extra round never asks to speak.
    const exerciseType = chooseExerciseType({ ...itemState, box: 1 }, quickTypes, previousType, planInput.randomNumber);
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
