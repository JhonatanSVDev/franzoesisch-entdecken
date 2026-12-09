import { describePracticeStreak, MAXIMUM_GAP_DAYS } from '../streak/practiceStreak';

describe('soft practice streak', () => {
  it('has no streak before the first practice day', () => {
    expect(describePracticeStreak([], '2026-12-07')).toEqual({ state: 'none', practiceDayCount: 0, restDaysLeft: 0 });
  });

  it('counts consecutive days and knows whether today is already done', () => {
    const practiceDays = ['2026-12-04', '2026-12-05', '2026-12-06'];
    expect(describePracticeStreak(practiceDays, '2026-12-06')).toEqual({ state: 'practicedToday', practiceDayCount: 3, restDaysLeft: 0 });
    expect(describePracticeStreak(practiceDays, '2026-12-07')).toEqual({ state: 'openToday', practiceDayCount: 3, restDaysLeft: 2 });
  });

  it('pauses (does not break) for one or two days without practice', () => {
    const practiceDays = ['2026-12-01', '2026-12-02'];
    expect(describePracticeStreak(practiceDays, '2026-12-04')).toEqual({ state: 'paused', practiceDayCount: 2, restDaysLeft: 1 });
    expect(describePracticeStreak(practiceDays, '2026-12-05')).toEqual({ state: 'paused', practiceDayCount: 2, restDaysLeft: 0 });
    expect(describePracticeStreak(practiceDays, '2026-12-06').state).toBe('none');
  });

  it('keeps counting across paused days, but not the paused days themselves', () => {
    // 1, 2, (3, 4 paused), 5, (6 paused), 7 → 4 practice days
    const practiceDays = ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-07'];
    expect(describePracticeStreak(practiceDays, '2026-12-07')).toEqual({ state: 'practicedToday', practiceDayCount: 4, restDaysLeft: 0 });
  });

  it('starts again after a gap longer than two missed days', () => {
    const practiceDays = ['2026-11-20', '2026-11-21', '2026-11-25', '2026-11-26'];
    expect(MAXIMUM_GAP_DAYS).toBe(3);
    expect(describePracticeStreak(practiceDays, '2026-11-26').practiceDayCount).toBe(2);
  });

  it('ignores duplicates and future days (debug day offset going back)', () => {
    expect(describePracticeStreak(['2026-12-06', '2026-12-06', '2026-12-09'], '2026-12-06')).toEqual({ state: 'practicedToday', practiceDayCount: 1, restDaysLeft: 0 });
  });

  it('crosses month and year boundaries', () => {
    expect(describePracticeStreak(['2026-12-30', '2027-01-01'], '2027-01-02')).toEqual({ state: 'openToday', practiceDayCount: 2, restDaysLeft: 2 });
  });
});
