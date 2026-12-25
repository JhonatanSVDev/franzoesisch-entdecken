import { germanTexts } from '../i18n/de';
import { TAB_HORIZONTAL_PADDING, tabBarLabelSize } from '../navigation/tabBarLabelSize';
import type { LeitnerItemState } from '../review/leitner';
import { summarizeTodayReview } from '../review/todayReviewSummary';

const { learn, review, words, more } = germanTexts.tabs;
const TAB_LABELS = [learn, review, words, more];

describe('words of the bottom bar', () => {
  it('has its designed size on an ordinary phone', () => {
    expect(tabBarLabelSize(TAB_LABELS, 360, 1)).toBe(16);
  });

  it('grows with the text size, but all four words stay on one line on a P20 Lite with everything at the maximum', () => {
    const labelSize = tabBarLabelSize(TAB_LABELS, 320, 1.3 * 1.4);
    expect(labelSize).toBeGreaterThan(16);
    const neededWidth = TAB_LABELS.join('').length * labelSize * 0.6 + TAB_LABELS.length * TAB_HORIZONTAL_PADDING * 2;
    expect(neededWidth).toBeLessThanOrEqual(320.001);
  });

  it('never gets smaller than 13', () => {
    expect(tabBarLabelSize(TAB_LABELS, 360, 0.8)).toBe(13);
    expect(tabBarLabelSize(TAB_LABELS, 100, 1)).toBe(13);
  });
});

describe('numbers of the tab «Wiederholen»', () => {
  const storedItem = (itemId: string, dueDay: string): LeitnerItemState => ({ itemId, box: 1, dueDay }) as LeitnerItemState;
  const storedItems = [storedItem('a', '2026-12-24'), storedItem('b', '2026-12-25'), storedItem('c', '2026-12-28')];

  it('counts the cards of today and names the next day after them', () => {
    expect(summarizeTodayReview(storedItems, '2026-12-25', 0, 12)).toMatchObject({ cardCount: 2, totalItemCount: 3, nextDueDay: '2026-12-28', isDailyLimitReached: false });
  });

  it('says when the daily limit is reached although words are still due', () => {
    expect(summarizeTodayReview(storedItems, '2026-12-25', 12, 12)).toMatchObject({ cardCount: 0, isDailyLimitReached: true });
  });

  it('has nothing to count before the first lesson', () => {
    expect(summarizeTodayReview([], '2026-12-25', 0, 12)).toMatchObject({ cardCount: 0, totalItemCount: 0, nextDueDay: null, isDailyLimitReached: false });
  });
});
