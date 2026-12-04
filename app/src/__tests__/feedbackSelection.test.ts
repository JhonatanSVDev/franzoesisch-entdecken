import { feedbackTemplates, selectFeedback, type FeedbackSelectionInput } from '../practice/feedback/feedbackTemplates';
import { spanishDebugTranslationByTemplateNumber, translateFeedbackForDebug } from '../practice/feedback/feedbackTemplatesSpanishDebug';
import { chooseGuidedFeedback } from '../practice/feedback/guidedFeedback';
import type { GuidedSentenceResult } from '../practice/scoring/resultMapping';

function sequenceRandom(values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
}

const baseInput: FeedbackSelectionInput = {
  resultType: 'fast',
  evaluationMode: 'detailedOnline',
  attemptNumber: 1,
  correctlySpokenWords: [
    { text: 'voudrais', accuracyScore: 91 },
    { text: 'baguette', accuracyScore: 97 },
  ],
  wordToImprove: 'plaît',
  lastUsedTemplateNumber: null,
};

function templateOf(templateNumber: number) {
  return feedbackTemplates.find((template) => template.templateNumber === templateNumber);
}

describe('selectFeedback (reviewed templates, unchanged)', () => {
  it('never repeats the previous template', () => {
    for (let run = 0; run < 200; run++) {
      const first = selectFeedback(baseInput, Math.random);
      const second = selectFeedback({ ...baseInput, lastUsedTemplateNumber: first.templateNumber }, Math.random);
      expect(second.templateNumber).not.toBe(first.templateNumber);
    }
  });

  it('fills the placeholders with the best words and the word to improve', () => {
    for (const randomValue of [0, 0.3, 0.6, 0.99]) {
      const selected = selectFeedback(baseInput, () => randomValue);
      expect(templateOf(selected.templateNumber)?.subtype).toBe('fastTwoGoodWords');
      expect(selected.message).not.toMatch(/\{/);
      expect(selected.message).toContain('baguette');
      expect(selected.message).toContain('plaît');
    }
  });

  it('uses fastOneGoodWord when only one word is worth praising (articles are never praised)', () => {
    const selected = selectFeedback({ ...baseInput, correctlySpokenWords: [{ text: 'baguette', accuracyScore: 90 }, { text: 'une', accuracyScore: 99 }] });
    expect(templateOf(selected.templateNumber)?.subtype).toBe('fastOneGoodWord');
    expect(selected.message).not.toContain('une ');
  });

  it('switches to the encourage category from attempt 3 if not perfekt, with the continue button', () => {
    const selected = selectFeedback({ ...baseInput, resultType: 'nochmalZusammen', attemptNumber: 3 });
    expect(templateOf(selected.templateNumber)?.subtype).toBe('encourageAfterThirdAttempt');
    expect(selected.showContinueButton).toBe(true);
    expect(selectFeedback({ ...baseInput, attemptNumber: 2 }).showContinueButton).toBe(false);
  });

  it('keeps perfekt on attempt 3', () => {
    const selected = selectFeedback({ ...baseInput, resultType: 'perfekt', attemptNumber: 3 });
    expect(templateOf(selected.templateNumber)?.subtype).toBe('perfekt');
  });

  it('only uses templates allowed in basic offline mode', () => {
    for (let run = 0; run < 200; run++) {
      const selected = selectFeedback({ ...baseInput, resultType: 'perfekt', evaluationMode: 'basicOffline' }, Math.random);
      expect(templateOf(selected.templateNumber)?.isAllowedInBasicOfflineMode).toBe(true);
    }
  });

  it('uses nochmalZusammenWithoutWords when no word went well', () => {
    const selected = selectFeedback({ ...baseInput, resultType: 'nochmalZusammen', correctlySpokenWords: [] });
    expect(templateOf(selected.templateNumber)?.subtype).toBe('nochmalZusammenWithoutWords');
  });
});

describe('chooseGuidedFeedback', () => {
  const guidedResult: GuidedSentenceResult = {
    resultType: 'fast',
    displayedWords: [],
    correctlySpokenWords: [{ text: 'baguette', accuracyScore: 97 }],
    wordToImprove: 'voudrais',
    contentMeanAccuracy: 80,
    flaggedContentWordCount: 1,
  };

  it('passes the result, attempt number and last template to selectFeedback', () => {
    const selected = chooseGuidedFeedback(guidedResult, 'detailedOnline', 1, null, sequenceRandom([0]));
    expect(templateOf(selected.templateNumber)?.subtype).toBe('fastOneGoodWord');
    expect(selected.message).toContain('voudrais');
    expect(chooseGuidedFeedback(guidedResult, 'detailedOnline', 3, null).showContinueButton).toBe(true);
  });
});

describe('Spanish debug translation', () => {
  it('has a translation for every template', () => {
    for (const template of feedbackTemplates) expect(spanishDebugTranslationByTemplateNumber[template.templateNumber]).toBeTruthy();
  });

  it('carries the placeholder words over from the German message', () => {
    for (let run = 0; run < 50; run++) {
      const selected = selectFeedback(baseInput, Math.random);
      const translation = translateFeedbackForDebug(selected.templateNumber, selected.message);
      expect(translation).not.toBeNull();
      expect(translation).not.toMatch(/\{/);
      if (templateOf(selected.templateNumber)?.text.includes('{wordToImprove}')) expect(translation).toContain('plaît');
    }
  });

  it('returns null for an unknown template number', () => {
    expect(translateFeedbackForDebug(999, 'x')).toBeNull();
  });
});
