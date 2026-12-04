import {
  addDays,
  applyReviewOutcome,
  calendarDayOf,
  chooseExerciseType,
  createItemState,
  daysBetween,
  intervalDaysForBox,
  nextBox,
  selectDailyReviewQueue,
  summarizeBoxes,
  type LeitnerBox,
  type LeitnerItemState,
} from '../review/leitner';

function itemState(itemId: string, box: LeitnerBox, dueDay: string): LeitnerItemState {
  return { itemId, lessonId: 'ep01-l1', box, dueDay, lastReviewedDay: null, lastExerciseType: null, reviewCount: 0 };
}

describe('calendar days', () => {
  it('uses the local day and shifts by the debug offset', () => {
    expect(calendarDayOf(new Date(2026, 11, 31, 23, 50))).toBe('2026-12-31');
    expect(calendarDayOf(new Date(2026, 11, 31, 23, 50), 1)).toBe('2027-01-01');
  });

  it('adds days across months, years and daylight saving', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2026-12-04', '2026-12-04')).toBe(0);
  });
});

describe('Leitner rules (PRD 5.1)', () => {
  it('has the intervals daily, 3, 7 and 21–30 days', () => {
    expect(intervalDaysForBox(1, 'a', 0)).toBe(1);
    expect(intervalDaysForBox(2, 'a', 0)).toBe(3);
    expect(intervalDaysForBox(3, 'a', 0)).toBe(7);
    const masteredIntervals = Array.from({ length: 50 }, (_, itemNumber) => intervalDaysForBox(4, `item-${itemNumber}`, itemNumber));
    expect(Math.min(...masteredIntervals)).toBeGreaterThanOrEqual(21);
    expect(Math.max(...masteredIntervals)).toBeLessThanOrEqual(30);
    expect(new Set(masteredIntervals).size).toBeGreaterThan(3);
  });

  it('moves up when correct, stays with a hint and goes down when wrong (never below 1)', () => {
    expect(nextBox(1, 'correct', 'chooseMeaning')).toBe(2);
    expect(nextBox(2, 'withHint', 'sayFromGerman')).toBe(2);
    expect(nextBox(3, 'incorrect', 'chooseFrench')).toBe(2);
    expect(nextBox(1, 'incorrect', 'chooseFrench')).toBe(1);
    expect(nextBox(4, 'correct', 'sayFromGerman')).toBe(4);
  });

  it('reaches box 4 (mastered) only by saying it (PRD 3.3)', () => {
    expect(nextBox(3, 'correct', 'chooseMeaning')).toBe(3);
    expect(nextBox(3, 'correct', 'sayFromGerman')).toBe(4);
    expect(nextBox(3, 'correct', 'listenAndRepeat')).toBe(4);
  });

  it('schedules a new item for tomorrow and a reviewed one after its new interval', () => {
    const newItem = createItemState('ep01-l1/bonjour', 'ep01-l1', 1, '2026-12-04');
    expect(newItem).toMatchObject({ box: 1, dueDay: '2026-12-05', reviewCount: 0 });
    expect(createItemState('x', 'l', 2, '2026-12-04').dueDay).toBe('2026-12-07');

    const reviewed = applyReviewOutcome(newItem, 'correct', 'chooseMeaning', '2026-12-05');
    expect(reviewed).toMatchObject({ box: 2, dueDay: '2026-12-08', lastReviewedDay: '2026-12-05', lastExerciseType: 'chooseMeaning', reviewCount: 1 });
    expect(applyReviewOutcome(reviewed, 'incorrect', 'sayFromGerman', '2026-12-08')).toMatchObject({ box: 1, dueDay: '2026-12-09' });
  });
});

describe('daily queue', () => {
  const today = '2026-12-10';

  it('takes only due items, box 1 first, then the longest waiting', () => {
    const queue = selectDailyReviewQueue(
      [itemState('late-box2', 2, '2026-12-01'), itemState('box1', 1, '2026-12-09'), itemState('future', 1, '2026-12-11'), itemState('older-box1', 1, '2026-12-02')],
      today,
      0,
      20,
    );
    expect(queue.map((queuedItem) => queuedItem.itemId)).toEqual(['older-box1', 'box1', 'late-box2']);
  });

  it('never shows more than the daily limit, counting reviews already done today', () => {
    const manyDueItems = Array.from({ length: 50 }, (_, itemNumber) => itemState(`item-${itemNumber.toString().padStart(2, '0')}`, 1, '2026-12-01'));
    expect(selectDailyReviewQueue(manyDueItems, today, 0, 20)).toHaveLength(20);
    expect(selectDailyReviewQueue(manyDueItems, today, 15, 20)).toHaveLength(5);
    expect(selectDailyReviewQueue(manyDueItems, today, 25, 20)).toHaveLength(0);
  });

  it('summarizes the boxes', () => {
    expect(summarizeBoxes([itemState('a', 1, today), itemState('b', 1, today), itemState('c', 4, today)])).toEqual([
      { box: 1, itemCount: 2 },
      { box: 2, itemCount: 0 },
      { box: 3, itemCount: 0 },
      { box: 4, itemCount: 1 },
    ]);
  });
});

describe('exercise variety', () => {
  const allTypes = ['chooseMeaning', 'chooseFrench', 'sayFromGerman', 'listenAndRepeat'] as const;

  it('does not repeat the item’s last type nor the previous card’s type', () => {
    for (let draw = 0; draw < 20; draw++) {
      const chosenType = chooseExerciseType({ box: 1, lastExerciseType: 'chooseMeaning' }, allTypes, 'chooseFrench', () => draw / 20);
      expect(['sayFromGerman', 'listenAndRepeat']).toContain(chosenType);
    }
  });

  it('asks to say it from box 3 on, so the item can become mastered', () => {
    expect(chooseExerciseType({ box: 3, lastExerciseType: 'sayFromGerman' }, allTypes, null, () => 0)).toBe('sayFromGerman');
    expect(chooseExerciseType({ box: 3, lastExerciseType: null }, ['chooseMeaning', 'listenAndRepeat'], null, () => 0)).toBe('listenAndRepeat');
  });

  it('falls back to the only available type', () => {
    expect(chooseExerciseType({ box: 1, lastExerciseType: 'listenAndRepeat' }, ['listenAndRepeat'], 'listenAndRepeat', () => 0.5)).toBe('listenAndRepeat');
    expect(() => chooseExerciseType({ box: 1, lastExerciseType: null }, [], null, () => 0)).toThrow();
  });
});
