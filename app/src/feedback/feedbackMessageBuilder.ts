import type { UiLanguage } from '../i18n/uiText';
import type { FeedbackResultType } from '../scoring/resultMapping';
import { feedbackTextByLanguage, type FeedbackTexts } from './feedbackTemplates';

export interface TemplatePlaceholderValues {
  goodWord: string | null;
  wordToImprove: string | null;
}

const PLACEHOLDER_PATTERN = /\{(goodWord|wordToImprove)\}/g;

/** Fills the placeholders; returns null if a needed value is missing. */
export function fillFeedbackTemplate(templateText: string, placeholderValues: TemplatePlaceholderValues): string | null {
  let hasMissingValue = false;
  const filledText = templateText.replace(PLACEHOLDER_PATTERN, (_placeholder, placeholderName: keyof TemplatePlaceholderValues) => {
    const placeholderValue = placeholderValues[placeholderName];
    if (!placeholderValue) hasMissingValue = true;
    return placeholderValue ?? '';
  });
  return hasMissingValue ? null : filledText;
}

/**
 * Picks templates in rotation per result type, so the same message never appears twice in a row.
 * Templates whose placeholders cannot be filled are skipped.
 */
export function createFeedbackMessagePicker(textsByLanguage: Record<UiLanguage, FeedbackTexts> = feedbackTextByLanguage) {
  const lastUsedTemplateIndex: Partial<Record<FeedbackResultType, number>> = {};
  let lastMessage: string | null = null;

  return function pickFeedbackMessage(
    resultType: FeedbackResultType,
    placeholderValues: TemplatePlaceholderValues,
    uiLanguage: UiLanguage = 'de',
  ): string {
    const languageTexts = textsByLanguage[uiLanguage];
    const availableTemplates = languageTexts.guidedSentenceTemplates[resultType];
    const startIndex = (lastUsedTemplateIndex[resultType] ?? -1) + 1;
    for (let offset = 0; offset < availableTemplates.length; offset++) {
      const templateIndex = (startIndex + offset) % availableTemplates.length;
      const filledMessage = fillFeedbackTemplate(availableTemplates[templateIndex]!, placeholderValues);
      if (filledMessage !== null && filledMessage !== lastMessage) {
        lastUsedTemplateIndex[resultType] = templateIndex;
        lastMessage = filledMessage;
        return filledMessage;
      }
    }
    // Every template needs a missing value (should not happen): fall back to a safe sentence.
    lastMessage = languageTexts.safeFallbackMessage;
    return lastMessage;
  };
}
