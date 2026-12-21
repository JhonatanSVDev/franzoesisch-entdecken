import { germanTexts } from '../i18n/de';
import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';
import { secondsLeftBeforeClosing, shouldShowWelcomeMessage, WELCOME_MESSAGE_WAIT_SECONDS } from '../welcome/welcomeMessageRules';

describe('welcome message on the first start', () => {
  it('is shown on a fresh install and to learners who used the app before', () => {
    expect(DEFAULT_APP_SETTINGS.hasSeenWelcomeMessage).toBe(false);
    expect(shouldShowWelcomeMessage(DEFAULT_APP_SETTINGS)).toBe(true);
    const settingsOfEarlierVersion = settingsFromStoredRows([{ setting_key: 'hasSeenMarkingsLegend', setting_value: 'true' }]);
    expect(shouldShowWelcomeMessage(settingsOfEarlierVersion)).toBe(true);
  });

  it('appears only once: after «Los geht’s!» the stored setting hides it for good', () => {
    const storedSettings = settingsFromStoredRows([{ setting_key: 'hasSeenWelcomeMessage', setting_value: 'true' }]);
    expect(shouldShowWelcomeMessage(storedSettings)).toBe(false);
    expect(isValidSettingValue('hasSeenWelcomeMessage', true)).toBe(true);
    expect(isValidSettingValue('hasSeenWelcomeMessage', 'ja')).toBe(false);
  });

  it('cannot be closed during the first 5 seconds', () => {
    expect(WELCOME_MESSAGE_WAIT_SECONDS).toBe(5);
    expect(secondsLeftBeforeClosing(0)).toBe(5);
    expect(secondsLeftBeforeClosing(999)).toBe(5);
    expect(secondsLeftBeforeClosing(1000)).toBe(4);
    expect(secondsLeftBeforeClosing(4001)).toBe(1);
    expect(secondsLeftBeforeClosing(5000)).toBe(0);
    expect(secondsLeftBeforeClosing(60_000)).toBe(0);
    expect(secondsLeftBeforeClosing(-300)).toBe(5);
  });

  it('counts down in German with singular and plural', () => {
    expect(germanTexts.welcome.waitButton(5)).toBe('Noch 5 Sekunden …');
    expect(germanTexts.welcome.waitButton(1)).toBe('Noch 1 Sekunde …');
    expect(germanTexts.welcome.startButton).toBe('Los geht’s!');
  });

  it('mentions practising, everyday life, speaking, the AI guides and Christmas', () => {
    const wholeMessage = [germanTexts.welcome.title, ...germanTexts.welcome.paragraphs].join(' ');
    expect(wholeMessage).toMatch(/Weihnachten/);
    expect(wholeMessage).toMatch(/Französisch/);
    expect(wholeMessage).toMatch(/Alltag/);
    expect(wholeMessage).toMatch(/sprichst/);
    expect(wholeMessage).toMatch(/«Mit KI üben»/);
  });
});
