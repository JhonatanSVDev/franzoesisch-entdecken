/**
 * Four-box Leitner system (PRD 5.1). Pure logic, no storage: easy to test and to reason about.
 *
 * | Box | Meaning                | Interval      |
 * | 1   | new or difficult       | daily         |
 * | 2   | being consolidated     | every 3 days  |
 * | 3   | established            | every 7 days  |
 * | 4   | mastered               | 21–30 days    |
 *
 * Correct without help → one box up; correct with a hint → same box; wrong → one box down (min 1).
 * PRD 3.3: recognising a phrase is not mastering it — box 4 is only reached by saying it.
 * Days are local calendar days ("YYYY-MM-DD"), so a review done at 23:50 and one at 00:10 are on
 * different days, and daylight-saving changes never shift a due date.
 */

export type LeitnerBox = 1 | 2 | 3 | 4;
export type ReviewOutcome = 'correct' | 'withHint' | 'incorrect';

/**
 * Recognition: choose an answer (also by ear, or the word for a gap). Production: say the phrase
 * (needed for box 4) or write a word.
 */
export type ReviewExerciseType =
  | 'chooseMeaning'
  | 'chooseFrench'
  | 'listenAndChoose'
  | 'completeGap'
  | 'typeWord'
  | 'sayFromGerman'
  | 'listenAndRepeat';
export const REVIEW_EXERCISE_TYPES: readonly ReviewExerciseType[] = [
  'chooseMeaning',
  'chooseFrench',
  'listenAndChoose',
  'completeGap',
  'typeWord',
  'sayFromGerman',
  'listenAndRepeat',
];
export const PRODUCTION_EXERCISE_TYPES: ReadonlySet<ReviewExerciseType> = new Set(['sayFromGerman', 'listenAndRepeat']);

/** "YYYY-MM-DD" in the phone's time zone. */
export type CalendarDay = string;

export interface LeitnerItemState {
  itemId: string;
  lessonId: string;
  box: LeitnerBox;
  dueDay: CalendarDay;
  lastReviewedDay: CalendarDay | null;
  lastExerciseType: ReviewExerciseType | null;
  reviewCount: number;
}

export const MASTERED_BOX: LeitnerBox = 4;
const MASTERED_MINIMUM_INTERVAL_DAYS = 21;
const MASTERED_INTERVAL_SPREAD_DAYS = 10; // 21..30
const INTERVAL_DAYS_BY_BOX: Record<Exclude<LeitnerBox, 4>, number> = { 1: 1, 2: 3, 3: 7 };

// ---------- calendar days ----------

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Local calendar day of a moment, optionally shifted (debug: "pretend it is tomorrow"). */
export function calendarDayOf(moment: Date, offsetDays = 0): CalendarDay {
  const shiftedMoment = new Date(moment.getFullYear(), moment.getMonth(), moment.getDate() + offsetDays);
  return `${shiftedMoment.getFullYear()}-${pad2(shiftedMoment.getMonth() + 1)}-${pad2(shiftedMoment.getDate())}`;
}

function parseCalendarDay(day: CalendarDay): number {
  const [yearText, monthText, dayText] = day.split('-');
  return Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText));
}

export function addDays(day: CalendarDay, dayCount: number): CalendarDay {
  const shifted = new Date(parseCalendarDay(day) + dayCount * 86_400_000);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function daysBetween(fromDay: CalendarDay, toDay: CalendarDay): number {
  return Math.round((parseCalendarDay(toDay) - parseCalendarDay(fromDay)) / 86_400_000);
}

// ---------- boxes and intervals ----------

/** Small stable hash, so box-4 intervals are spread over 21–30 days instead of piling up on one day. */
function stableHash(text: string): number {
  let hashValue = 2166136261;
  for (let characterIndex = 0; characterIndex < text.length; characterIndex += 1) {
    hashValue ^= text.charCodeAt(characterIndex);
    hashValue = Math.imul(hashValue, 16777619);
  }
  return hashValue >>> 0;
}

export function intervalDaysForBox(box: LeitnerBox, itemId: string, reviewCount: number): number {
  if (box === 4) return MASTERED_MINIMUM_INTERVAL_DAYS + (stableHash(`${itemId}#${reviewCount}`) % MASTERED_INTERVAL_SPREAD_DAYS);
  return INTERVAL_DAYS_BY_BOX[box];
}

export function nextBox(currentBox: LeitnerBox, outcome: ReviewOutcome, exerciseType: ReviewExerciseType): LeitnerBox {
  if (outcome === 'incorrect') return Math.max(1, currentBox - 1) as LeitnerBox;
  if (outcome === 'withHint') return currentBox;
  const raisedBox = Math.min(MASTERED_BOX, currentBox + 1) as LeitnerBox;
  if (raisedBox === MASTERED_BOX && !PRODUCTION_EXERCISE_TYPES.has(exerciseType)) return currentBox;
  return raisedBox;
}

/** A new item: box 1 (box 2 when the lesson was skipped with «Das kann ich schon»), first review after its interval. */
export function createItemState(itemId: string, lessonId: string, entryBox: LeitnerBox, today: CalendarDay): LeitnerItemState {
  return {
    itemId,
    lessonId,
    box: entryBox,
    dueDay: addDays(today, intervalDaysForBox(entryBox, itemId, 0)),
    lastReviewedDay: null,
    lastExerciseType: null,
    reviewCount: 0,
  };
}

export function applyReviewOutcome(
  itemState: LeitnerItemState,
  outcome: ReviewOutcome,
  exerciseType: ReviewExerciseType,
  today: CalendarDay,
): LeitnerItemState {
  const box = nextBox(itemState.box, outcome, exerciseType);
  const reviewCount = itemState.reviewCount + 1;
  return {
    ...itemState,
    box,
    dueDay: addDays(today, intervalDaysForBox(box, itemState.itemId, reviewCount)),
    lastReviewedDay: today,
    lastExerciseType: exerciseType,
    reviewCount,
  };
}

// ---------- daily queue ----------

/**
 * Today's reviews: at most dailyLimit per day (counting reviews already done today). After days
 * without practice the learner does not see a mountain of work: box 1 comes first, then the items
 * that have waited longest; the rest stays due for the following days.
 */
export function selectDailyReviewQueue(
  itemStates: readonly LeitnerItemState[],
  today: CalendarDay,
  reviewsDoneToday: number,
  dailyLimit: number,
): LeitnerItemState[] {
  const remainingToday = Math.max(0, dailyLimit - reviewsDoneToday);
  return itemStates
    .filter((itemState) => itemState.dueDay <= today)
    .sort((first, second) => first.box - second.box || first.dueDay.localeCompare(second.dueDay) || first.itemId.localeCompare(second.itemId))
    .slice(0, remainingToday);
}

export function countDueItems(itemStates: readonly LeitnerItemState[], today: CalendarDay): number {
  return itemStates.filter((itemState) => itemState.dueDay <= today).length;
}

// ---------- exercise variety ----------

/**
 * PRD 5.1: reviews vary the exercise type so the learner does not memorise positions.
 * - box 3 and up: a speaking exercise (needed for box 4), saying it from German when possible;
 * - otherwise: not the type this item had last time, nor the type of the previous card.
 */
export function chooseExerciseType(
  itemState: Pick<LeitnerItemState, 'box' | 'lastExerciseType'>,
  availableTypes: readonly ReviewExerciseType[],
  previousTypeInSession: ReviewExerciseType | null,
  randomNumber: () => number,
): ReviewExerciseType {
  if (availableTypes.length === 0) throw new Error('No review exercise available');
  if (itemState.box >= 3) {
    if (availableTypes.includes('sayFromGerman')) return 'sayFromGerman';
    if (availableTypes.includes('listenAndRepeat')) return 'listenAndRepeat';
  }
  const withoutBoth = availableTypes.filter((exerciseType) => exerciseType !== itemState.lastExerciseType && exerciseType !== previousTypeInSession);
  const withoutLast = availableTypes.filter((exerciseType) => exerciseType !== itemState.lastExerciseType);
  const candidates = withoutBoth.length > 0 ? withoutBoth : withoutLast.length > 0 ? withoutLast : availableTypes;
  return candidates[Math.min(candidates.length - 1, Math.floor(randomNumber() * candidates.length))]!;
}

export interface BoxOverview {
  box: LeitnerBox;
  itemCount: number;
}

export function summarizeBoxes(itemStates: readonly LeitnerItemState[]): BoxOverview[] {
  return ([1, 2, 3, 4] as const).map((box) => ({ box, itemCount: itemStates.filter((itemState) => itemState.box === box).length }));
}
