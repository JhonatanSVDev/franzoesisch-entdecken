/**
 * German translation in dialogues (PRD 3.3), by difficulty mode. Pure rules, no React.
 *
 * | Mode           | At the start  | «Alle Übersetzungen zeigen» switch       | Line by line          |
 * | Entspannt      | all visible   | yes (starts on, not remembered)          | when the switch is off |
 * | Normal         | hidden        | yes (starts as she left it last time)    | yes                    |
 * | Herausfordernd | hidden        | no                                       | yes                    |
 *
 * The tappable words of the Lesen documents show their meaning in every mode (not affected here).
 */

export type TranslationMode = 'visible' | 'hiddenWithShowAllSwitch' | 'hiddenLineByLine';

export interface DialogueTranslationRules {
  /** The switch above the dialogue that shows or hides every translation at once. */
  offersShowAllSwitch: boolean;
  /** Whether every translation is visible when the dialogue opens. */
  initiallyShowsAllTranslations: boolean;
  /** Normal only: the switch keeps her last choice from one lesson to the next. */
  remembersShowAllChoice: boolean;
}

/** rememberedShowAllChoice: her last choice of the switch in «Normal» (off until she turns it on). */
export function dialogueTranslationRules(translationMode: TranslationMode, rememberedShowAllChoice: boolean): DialogueTranslationRules {
  switch (translationMode) {
    case 'visible':
      return { offersShowAllSwitch: true, initiallyShowsAllTranslations: true, remembersShowAllChoice: false };
    case 'hiddenWithShowAllSwitch':
      return { offersShowAllSwitch: true, initiallyShowsAllTranslations: rememberedShowAllChoice, remembersShowAllChoice: true };
    case 'hiddenLineByLine':
      return { offersShowAllSwitch: false, initiallyShowsAllTranslations: false, remembersShowAllChoice: false };
  }
}

/** A line shows its translation when all are shown, or when she opened it with «Übersetzung zeigen». */
export function isLineTranslationVisible(areAllTranslationsShown: boolean, isLineTranslationOpened: boolean): boolean {
  return areAllTranslationsShown || isLineTranslationOpened;
}

/** «Übersetzung zeigen» under a line only makes sense while not all translations are shown. */
export function offersLineTranslationToggle(areAllTranslationsShown: boolean): boolean {
  return !areAllTranslationsShown;
}

/** The one-time notice «Die Übersetzung ist jetzt versteckt …» the first time a dialogue opens without it. */
export function showsHiddenTranslationNotice(rules: DialogueTranslationRules, hasSeenHiddenTranslationNotice: boolean): boolean {
  return !rules.initiallyShowsAllTranslations && !hasSeenHiddenTranslationNotice;
}
