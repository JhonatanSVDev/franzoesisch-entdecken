jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '7' }));

import { buildErrorReportText } from '../errors/errorReport';
import { germanTexts } from '../i18n/de';
import { describeError } from '../persistence/errorLogRepository';
import {
  DAILY_REVIEW_LIMIT_BY_PACE,
  DEFAULT_APP_SETTINGS,
  effectiveDayOffset,
  FONT_SCALE_BY_LEVEL,
  isValidSettingValue,
  settingsFromStoredRows,
} from '../persistence/settingsRepository';
import { formatReminderTime, shiftReminderMinutes, splitReminderTime } from '../reminder/reminderTime';
import { scaledFontStyle } from '../ui/fontScaling';

describe('settings', () => {
  it('starts with the reminder off, normal text and the relaxed pace', () => {
    expect(DEFAULT_APP_SETTINGS).toMatchObject({ isDailyReminderEnabled: false, fontSizeLevel: 'normal', learningPace: 'entspannt', listeningSpeed: 'normal' });
  });

  it('keeps the daily review limit within the PRD maximum of 20', () => {
    expect(Math.max(...Object.values(DAILY_REVIEW_LIMIT_BY_PACE))).toBeLessThanOrEqual(20);
  });

  it('reads stored rows and drops broken or unknown values', () => {
    const storedSettings = settingsFromStoredRows([
      { setting_key: 'fontSizeLevel', setting_value: '"sehrGross"' },
      { setting_key: 'learningPace', setting_value: '"schnell"' },
      { setting_key: 'isDailyReminderEnabled', setting_value: 'not json' },
      { setting_key: 'somethingOld', setting_value: '1' },
    ]);
    expect(storedSettings.fontSizeLevel).toBe('sehrGross');
    expect(storedSettings.learningPace).toBe('entspannt');
    expect(storedSettings.isDailyReminderEnabled).toBe(false);
    expect(storedSettings).not.toHaveProperty('somethingOld');
  });

  it('validates every kind of value', () => {
    expect(isValidSettingValue('dailyReminderMinutes', 1439)).toBe(true);
    expect(isValidSettingValue('dailyReminderMinutes', 1440)).toBe(false);
    expect(isValidSettingValue('dailyReminderMinutes', 12.5)).toBe(false);
    expect(isValidSettingValue('showsAllDialogueTranslationsInNormal', 'yes')).toBe(false);
  });

  it('uses the debug day offset only in debug mode', () => {
    expect(effectiveDayOffset({ isDebugModeEnabled: false, debugDayOffset: 3 })).toBe(0);
    expect(effectiveDayOffset({ isDebugModeEnabled: true, debugDayOffset: 3 })).toBe(3);
  });
});

describe('text size', () => {
  it('offers five sizes, from «Sehr klein» to «Sehr groß», each larger than the one before', () => {
    const fontSizeLevels = Object.keys(germanTexts.settings.fontSizeLevels) as (keyof typeof FONT_SCALE_BY_LEVEL)[];
    expect(fontSizeLevels).toEqual(['sehrKlein', 'klein', 'normal', 'gross', 'sehrGross']);
    expect(fontSizeLevels.map((fontSizeLevel) => FONT_SCALE_BY_LEVEL[fontSizeLevel])).toEqual([0.8, 0.9, 1, 1.2, 1.4]);
    for (const fontSizeLevel of fontSizeLevels) expect(isValidSettingValue('fontSizeLevel', fontSizeLevel)).toBe(true);
    expect(isValidSettingValue('fontSizeLevel', 'winzig')).toBe(false);
  });

  it('never shrinks a text below 12, and leaves a text designed smaller as it is', () => {
    expect(scaledFontStyle({ fontSize: 20, lineHeight: 30 }, 0.8)).toEqual({ fontSize: 16, lineHeight: 24 });
    expect(scaledFontStyle({ fontSize: 14, lineHeight: 21 }, 0.8)).toEqual({ fontSize: 12, lineHeight: 18 });
    expect(scaledFontStyle({ fontSize: 11 }, 0.8)).toEqual({ fontSize: 11 });
  });

  it('scales explicit font sizes and line heights, and leaves inherited sizes alone', () => {
    expect(scaledFontStyle({ fontSize: 20, lineHeight: 27 }, 1.2)).toEqual({ fontSize: 24, lineHeight: 27 * 1.2 });
    expect(scaledFontStyle({ fontSize: 20 }, 1)).toBeNull();
    expect(scaledFontStyle({}, 1.4)).toBeNull();
    expect(scaledFontStyle(undefined, 1.4)).toBeNull();
  });
});

describe('reminder time', () => {
  it('moves in half hours around midnight and formats as 24-hour time', () => {
    expect(shiftReminderMinutes(18 * 60, 1)).toBe(18 * 60 + 30);
    expect(shiftReminderMinutes(0, -1)).toBe(23 * 60 + 30);
    expect(shiftReminderMinutes(23 * 60 + 30, 1)).toBe(0);
    expect(formatReminderTime(9 * 60 + 30)).toBe('09:30');
    expect(splitReminderTime(18 * 60 + 30)).toEqual({ hour: 18, minute: 30 });
  });
});

describe('error report (PRD 6.7)', () => {
  it('describes thrown values of any kind', () => {
    expect(describeError(new TypeError('boom')).message).toBe('TypeError: boom');
    expect(describeError('plain text').message).toBe('plain text');
    expect(describeError({ status: 401 }).message).toBe('{"status":401}');
    expect(describeError('x'.repeat(2000)).message).toHaveLength(500);
  });

  it('lists versions, device and the newest errors', () => {
    const reportText = buildErrorReportText(
      [{ entryId: 3, createdAt: '2026-12-04T10:00:00Z', errorSource: 'content', message: 'manifest HTTP 500', details: null, appVersion: '1.0.0 (7)', contentVersion: 'abc' }],
      { appVersion: '1.0.0 (7)', contentVersion: 'abc', deviceDescription: 'Google Pixel 7 · android 15 (API 35)', generatedAt: new Date('2026-12-04T12:00:00Z') },
    );
    expect(reportText).toContain('App: 1.0.0 (7)');
    expect(reportText).toContain('Gerät: Google Pixel 7');
    expect(reportText).toContain('[content]');
    expect(reportText).toContain('manifest HTTP 500');
  });

  it('says so when there is nothing to report', () => {
    const reportText = buildErrorReportText([], { appVersion: '1', contentVersion: null, deviceDescription: 'x', generatedAt: new Date(0) });
    expect(reportText).toContain('Keine Fehler gespeichert.');
  });
});

describe('settings texts in «Lernen»', () => {
  it('names the daily review choice by its limits, not «Tempo» or «Entspannt»', () => {
    expect(germanTexts.settings.learningPace).toBe('Wiederholungen pro Tag');
    expect(germanTexts.settings.learningPaces).toEqual({
      entspannt: `Weniger (bis ${DAILY_REVIEW_LIMIT_BY_PACE.entspannt})`,
      zuegig: `Mehr (bis ${DAILY_REVIEW_LIMIT_BY_PACE.zuegig})`,
    });
    expect(Object.values(germanTexts.settings.learningPaces).join(' ')).not.toMatch(/Entspannt|Zügig|Tempo/);
  });

  it('describes Herausfordernd with line-by-line translation', () => {
    expect(germanTexts.difficulty.descriptions.challenging).toBe('Natürliches Tempo, Übersetzung nur einzeln, ohne Beispielantwort, eine Frage mehr.');
  });
});
