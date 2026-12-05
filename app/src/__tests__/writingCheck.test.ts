import { germanTexts } from '../i18n/de';
import { isWritingEditable, writingCheckStateFromOutcome } from '../lesson/writingCheck';

const feedback = {
  isMeaningfulAnswer: true,
  praiseGerman: 'Schön!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'perfekt' as const,
};

describe('Schreiben check', () => {
  it('shows the Worker feedback when the check worked', () => {
    expect(writingCheckStateFromOutcome({ succeeded: true, responseBody: feedback, rawResponseBody: feedback, latencyMilliseconds: 800 })).toEqual({
      phase: 'feedback',
      feedback,
    });
  });

  it('offers the example comparison offline', () => {
    for (const failureKind of ['network', 'timeout', 'notConfigured'] as const) {
      expect(writingCheckStateFromOutcome({ succeeded: false, failureKind, failureDetails: '', rawResponseBody: null, latencyMilliseconds: 0 })).toEqual({
        phase: 'comparison',
        reasonMessage: germanTexts.lesson.offlineWritingIntro,
      });
    }
  });

  it('explains a failed check differently from no internet', () => {
    expect(writingCheckStateFromOutcome({ succeeded: false, failureKind: 'httpError', failureDetails: 'HTTP 429', rawResponseBody: null, latencyMilliseconds: 0 })).toEqual({
      phase: 'comparison',
      reasonMessage: germanTexts.lesson.writingCheckUnavailable,
    });
  });

  it('locks the text field until «Nochmal versuchen»', () => {
    expect(isWritingEditable({ phase: 'writing' })).toBe(true);
    expect(isWritingEditable({ phase: 'checking' })).toBe(false);
    expect(isWritingEditable({ phase: 'selfConfirmed' })).toBe(false);
  });
});
