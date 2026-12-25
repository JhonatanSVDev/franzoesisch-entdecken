/** Pure: the numbers of the tab «Wiederholen», from the stored review items. */
import { selectDailyReviewQueue, summarizeBoxes, type BoxOverview, type CalendarDay, type LeitnerItemState } from './leitner';

export interface TodayReviewSummary {
  cardCount: number;
  totalItemCount: number;
  boxOverview: BoxOverview[];
  /** The first day with something to review after today's cards; null when there is none. */
  nextDueDay: CalendarDay | null;
  isDailyLimitReached: boolean;
}

export function summarizeTodayReview(itemStates: readonly LeitnerItemState[], today: CalendarDay, reviewsDoneToday: number, dailyLimit: number): TodayReviewSummary {
  const todayQueue = selectDailyReviewQueue(itemStates, today, reviewsDoneToday, dailyLimit);
  const queuedItemIds = new Set(todayQueue.map((itemState) => itemState.itemId));
  const laterDueDays = itemStates.filter((itemState) => !queuedItemIds.has(itemState.itemId)).map((itemState) => itemState.dueDay).sort();
  return {
    cardCount: todayQueue.length,
    totalItemCount: itemStates.length,
    boxOverview: summarizeBoxes(itemStates),
    nextDueDay: laterDueDays[0] ?? null,
    isDailyLimitReached: todayQueue.length === 0 && itemStates.some((itemState) => itemState.dueDay <= today),
  };
}
