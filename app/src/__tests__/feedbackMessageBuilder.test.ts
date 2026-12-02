import { createFeedbackMessagePicker, fillFeedbackTemplate } from '../feedback/feedbackMessageBuilder';
import { guidedSentenceTemplates } from '../feedback/feedbackTemplates';

const placeholderValues = { goodWord: 'baguette', wordToImprove: 'voudrais' };

describe('fillFeedbackTemplate', () => {
  it('fills both placeholders', () => {
    expect(fillFeedbackTemplate("‚{goodWord}' und ‚{wordToImprove}'", placeholderValues)).toBe("‚baguette' und ‚voudrais'");
  });

  it('returns null when a value is missing', () => {
    expect(fillFeedbackTemplate('{goodWord}', { goodWord: null, wordToImprove: null })).toBeNull();
  });
});

describe('createFeedbackMessagePicker', () => {
  it('never repeats the same message twice in a row', () => {
    const pickFeedbackMessage = createFeedbackMessagePicker();
    let previousMessage = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const nextMessage = pickFeedbackMessage('fast', placeholderValues);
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

  it('templates never contain the word „falsch", grades or percentages', () => {
    const allTemplates = Object.values(guidedSentenceTemplates).flat();
    for (const templateText of allTemplates) {
      expect(templateText).not.toMatch(/falsch|%|\bNote\b/i);
    }
  });
});
