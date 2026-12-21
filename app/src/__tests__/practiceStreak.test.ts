import { describePracticeStreak, MAXIMUM_GAP_DAYS } from '../streak/practiceStreak';
import { germanTexts } from '../i18n/de';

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

describe('streak texts in German', () => {
  const { home } = germanTexts;

  it('uses the singular «Übungstag» for one day in every streak state', () => {
    expect(home.streakPracticedToday(1)).toContain('1 Übungstag ');
    expect(home.streakOpenToday(1)).toContain('1 Übungstag.');
    expect(home.streakPaused(1)).toBe('1 Übungstag. Deine Serie macht gerade Pause – sie wartet auf dich.');
  });

  it('uses the plural «Übungstage» for more than one day', () => {
    expect(home.streakPaused(4)).toBe('4 Übungstage. Deine Serie macht gerade Pause – sie wartet auf dich.');
    expect(home.streakOpenToday(2)).toContain('2 Übungstage.');
    expect(home.streakPracticedToday(3)).toContain('3 Übungstage in Folge');
  });
});
