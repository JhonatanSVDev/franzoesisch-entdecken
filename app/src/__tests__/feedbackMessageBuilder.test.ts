import { createFeedbackMessagePicker, fillFeedbackTemplate } from '../feedback/feedbackMessageBuilder';
import { feedbackTextByLanguage } from '../feedback/feedbackTemplates';

const placeholderValues = { goodWord: 'baguette', wordToImprove: 'voudrais' };

describe('fillFeedbackTemplate', () => {
  it('fills both placeholders', () => {
    expect(fillFeedbackTemplate('‚{goodWord}‘ und ‚{wordToImprove}‘', placeholderValues)).toBe('‚baguette‘ und ‚voudrais‘');
  });

  it('returns null when a value is missing', () => {
    expect(fillFeedbackTemplate('{goodWord}', { goodWord: null, wordToImprove: null })).toBeNull();
  });
});

describe('createFeedbackMessagePicker', () => {
  it.each(['de', 'es'] as const)('never repeats the same message twice in a row (%s)', (uiLanguage) => {
    const pickFeedbackMessage = createFeedbackMessagePicker();
    let previousMessage = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const nextMessage = pickFeedbackMessage('fast', placeholderValues, uiLanguage);
      expect(nextMessage).not.toBe(previousMessage);
      previousMessage = nextMessage;
    }
  });

  it('skips templates whose placeholders cannot be filled', () => {
    const pickFeedbackMessage = createFeedbackMessagePicker();
    for (let attempt = 0; attempt < 8; attempt++) {
      expect(pickFeedbackMessage('perfekt', { goodWord: null, wordToImprove: null })).not.toContain('{');
    }
  });

  it('uses the requested language', () => {
    const pickFeedbackMessage = createFeedbackMessagePicker();
    const spanishMessages = feedbackTextByLanguage.es.guidedSentenceTemplates.nochmalZusammen;
    expect(spanishMessages).toContain(pickFeedbackMessage('nochmalZusammen', placeholderValues, 'es'));
  });

  it('no template contains „falsch", «incorrecto», grades or percentages', () => {
    for (const languageTexts of Object.values(feedbackTextByLanguage)) {
      for (const templateText of Object.values(languageTexts.guidedSentenceTemplates).flat()) {
        expect(templateText).not.toMatch(/falsch|incorrect|%|\bNote\b|\bnota\b/i);
      }
    }
  });

  it('German and Spanish have the same number of templates per result', () => {
    for (const resultType of ['perfekt', 'fast', 'nochmalZusammen'] as const) {
      expect(feedbackTextByLanguage.es.guidedSentenceTemplates[resultType]).toHaveLength(
        feedbackTextByLanguage.de.guidedSentenceTemplates[resultType].length,
      );
    }
  });
});
