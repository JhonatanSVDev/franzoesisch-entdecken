import { behaviorOf, DIFFICULTY_BEHAVIOR } from '../difficulty/difficultyRules';
import {
  dialogueTranslationRules,
  isLineTranslationVisible,
  offersLineTranslationToggle,
  showsHiddenTranslationNotice,
} from '../difficulty/translationVisibility';
import { DEFAULT_APP_SETTINGS, settingsFromStoredRows } from '../persistence/settingsRepository';

const rulesForMode = (difficultyMode: keyof typeof DIFFICULTY_BEHAVIOR, rememberedShowAllChoice = false) =>
  dialogueTranslationRules(DIFFICULTY_BEHAVIOR[difficultyMode].translationMode, rememberedShowAllChoice);

describe('translation in dialogues by difficulty mode (PRD 3.3)', () => {
  it('Entspannt: every translation is visible; the switch can hide them, without remembering it', () => {
    expect(rulesForMode('relaxed')).toEqual({ offersShowAllSwitch: true, initiallyShowsAllTranslations: true, remembersShowAllChoice: false });
    expect(rulesForMode('relaxed', false).initiallyShowsAllTranslations).toBe(true);
  });

  it('Normal: hidden at first, with the switch; the switch starts as she left it in the last lesson', () => {
    expect(rulesForMode('normal')).toEqual({ offersShowAllSwitch: true, initiallyShowsAllTranslations: false, remembersShowAllChoice: true });
    expect(rulesForMode('normal', true).initiallyShowsAllTranslations).toBe(true);
    expect(DEFAULT_APP_SETTINGS.showsAllDialogueTranslationsInNormal).toBe(false);
  });

  it('Herausfordernd: hidden, no switch, even if she turned it on in a Normal lesson', () => {
    expect(rulesForMode('challenging', true)).toEqual({ offersShowAllSwitch: false, initiallyShowsAllTranslations: false, remembersShowAllChoice: false });
  });

  it('outside a lesson the dialogue behaves like Normal', () => {
    expect(dialogueTranslationRules(behaviorOf(null).translationMode, false)).toEqual(rulesForMode('normal'));
  });

  it('shows a line when all are shown or when that line was opened, and offers «Übersetzung zeigen» only when hidden', () => {
    expect(isLineTranslationVisible(true, false)).toBe(true);
    expect(isLineTranslationVisible(false, true)).toBe(true);
    expect(isLineTranslationVisible(false, false)).toBe(false);
    expect(offersLineTranslationToggle(false)).toBe(true);
    expect(offersLineTranslationToggle(true)).toBe(false);
  });

  it('shows the hidden-translation notice once, only when the translation starts hidden', () => {
    expect(showsHiddenTranslationNotice(rulesForMode('normal'), false)).toBe(true);
    expect(showsHiddenTranslationNotice(rulesForMode('challenging'), false)).toBe(true);
    expect(showsHiddenTranslationNotice(rulesForMode('normal'), true)).toBe(false);
    expect(showsHiddenTranslationNotice(rulesForMode('relaxed'), false)).toBe(false);
    expect(showsHiddenTranslationNotice(rulesForMode('normal', true), false)).toBe(false);
  });

  it('ignores the old setting «Übersetzung im Gespräch zeigen» (on for everyone before 1.2.1)', () => {
    const storedSettings = settingsFromStoredRows([{ setting_key: 'showTranslationByDefault', setting_value: 'true' }]);
    expect(storedSettings.showsAllDialogueTranslationsInNormal).toBe(false);
    expect('showTranslationByDefault' in storedSettings).toBe(false);
  });
});
