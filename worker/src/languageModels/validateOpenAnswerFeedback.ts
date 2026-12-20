import type { ModelFeedbackResultType, OpenAnswerFeedback } from './feedbackLanguageModel';
import { findNonGermanText } from './germanLanguageCheck';

const VALID_RESULT_TYPES: readonly ModelFeedbackResultType[] = ['perfekt', 'fast', 'nochmalZusammen'];

export type FeedbackValidationResult =
  | { isValid: true; feedback: OpenAnswerFeedback }
  | { isValid: false; validationProblem: string; isRetryable: boolean };

function readOptionalText(candidateValue: unknown): string | null | undefined {
  if (candidateValue === null || candidateValue === undefined) return null;
  if (typeof candidateValue !== 'string') return undefined; // wrong type
  const trimmedText = candidateValue.trim();
  return trimmedText === '' || trimmedText.toLowerCase() === 'null' ? null : trimmedText;
}

/**
 * Test 3: Llama answered praiseGerman "," and Mistral "" for off-topic answers. The judgement itself
 * was right, so only the praise is replaced by a fixed German sentence (translated by the app).
 */
export const FALLBACK_PRAISE_MEANINGFUL = 'Gut gemacht – du hast auf die Frage geantwortet!';
export const FALLBACK_PRAISE_NOT_MEANINGFUL = 'Schön, dass du etwas auf Französisch gesagt hast!';

function hasRealWords(praiseText: string): boolean {
  return (praiseText.match(/\p{L}{2,}/gu) ?? []).length >= 2;
}

function fallbackPraiseFor(isMeaningfulAnswer: boolean): string {
  return isMeaningfulAnswer ? FALLBACK_PRAISE_MEANINGFUL : FALLBACK_PRAISE_NOT_MEANINGFUL;
}

/**
 * Test mode only: German text → Spanish translation from the optional *SpanishDebug fields. Never part
 * of the validity check (a missing or odd translation does not cost the learner her feedback).
 */
export function readSpanishDebugTranslations(feedbackFields: Record<string, unknown>, correctionGerman: string | null): Record<string, string> | undefined {
  const translations: Record<string, string> = {};
  const praiseGerman = typeof feedbackFields.praiseGerman === 'string' ? feedbackFields.praiseGerman.trim() : '';
  const praiseSpanish = readOptionalText(feedbackFields.praiseSpanishDebug);
  const correctionSpanish = readOptionalText(feedbackFields.correctionSpanishDebug);
  if (praiseGerman && praiseSpanish) translations[praiseGerman] = praiseSpanish;
  if (correctionGerman && correctionSpanish) translations[correctionGerman] = correctionSpanish;
  return Object.keys(translations).length > 0 ? translations : undefined;
}

/**
 * Strictly checks the LLM JSON and fixes small inconsistencies so the app always receives
 * something coherent:
 * - not meaningful → resultType "nochmalZusammen" and no correction;
 * - "perfekt" with a correction → "fast";
 * - "fast" without any correction → "perfekt";
 * - the word „falsch" is never allowed in learner-facing text.
 */
export function validateOpenAnswerFeedback(candidateFeedback: unknown): FeedbackValidationResult {
  if (typeof candidateFeedback !== 'object' || candidateFeedback === null || Array.isArray(candidateFeedback)) {
    return { isValid: false, validationProblem: 'not an object', isRetryable: false };
  }
  const feedbackFields = candidateFeedback as Record<string, unknown>;

  if (typeof feedbackFields.isMeaningfulAnswer !== 'boolean') {
    return { isValid: false, validationProblem: 'isMeaningfulAnswer must be boolean', isRetryable: false };
  }
  if (typeof feedbackFields.praiseGerman !== 'string') {
    return { isValid: false, validationProblem: 'praiseGerman must be a string', isRetryable: false };
  }
  const correctionGerman = readOptionalText(feedbackFields.correctionGerman);
  const correctedSentence = readOptionalText(feedbackFields.correctedSentence);
  if (correctionGerman === undefined) return { isValid: false, validationProblem: 'correctionGerman must be string or null', isRetryable: false };
  if (correctedSentence === undefined) return { isValid: false, validationProblem: 'correctedSentence must be string or null', isRetryable: false };
  if (!VALID_RESULT_TYPES.includes(feedbackFields.resultType as ModelFeedbackResultType)) {
    return { isValid: false, validationProblem: `resultType must be one of ${VALID_RESULT_TYPES.join(', ')}`, isRetryable: false };
  }

  const learnerFacingText = [feedbackFields.praiseGerman, correctionGerman ?? ''].join(' ');
  if (/\bfalsch|\bincorrect/i.test(learnerFacingText)) {
    return { isValid: false, validationProblem: 'learner-facing text contains „falsch"', isRetryable: false };
  }

  const nonGermanText = findNonGermanText([feedbackFields.praiseGerman, correctionGerman ?? '']);
  if (nonGermanText) {
    return { isValid: false, validationProblem: `learner-facing text is not German (${nonGermanText})`, isRetryable: true };
  }

  const isMeaningfulAnswer = feedbackFields.isMeaningfulAnswer;
  let resultType = feedbackFields.resultType as ModelFeedbackResultType;
  let finalCorrection = correctionGerman;
  let finalCorrectedSentence = correctedSentence;

  if (!isMeaningfulAnswer) {
    resultType = 'nochmalZusammen';
    finalCorrection = null;
    finalCorrectedSentence = null;
  } else if (resultType === 'nochmalZusammen') {
    resultType = finalCorrection ? 'fast' : 'perfekt';
  } else if (resultType === 'perfekt' && finalCorrection) {
    resultType = 'fast';
  } else if (resultType === 'fast' && !finalCorrection && !finalCorrectedSentence) {
    resultType = 'perfekt';
  }

  const spanishDebug = readSpanishDebugTranslations(feedbackFields, correctionGerman);
  return {
    isValid: true,
    feedback: {
      ...(spanishDebug ? { spanishDebug } : {}),
      isMeaningfulAnswer,
      praiseGerman: hasRealWords(feedbackFields.praiseGerman) ? feedbackFields.praiseGerman.trim() : fallbackPraiseFor(isMeaningfulAnswer),
      correctionGerman: finalCorrection,
      correctedSentence: finalCorrectedSentence,
      resultType,
      exampleSuggestion: null,
    },
  };
}

/**
 * Used whenever every language model failed or answered invalid JSON. It praises the effort without
 * judging the content: resultType "neutral" and isMeaningfulAnswer null, so the app shows no label.
 */
export const NEUTRAL_FALLBACK_FEEDBACK: OpenAnswerFeedback = {
  isMeaningfulAnswer: null,
  praiseGerman: 'Schön, dass du auf Französisch geantwortet hast! Jedes Sprechen bringt dich weiter.',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'neutral',
  exampleSuggestion: null,
};

export const NOTHING_HEARD_FEEDBACK: OpenAnswerFeedback = {
  isMeaningfulAnswer: false,
  praiseGerman: 'Ich habe dich leider nicht gut gehört. Versuch es gern noch einmal – ganz in Ruhe!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'nochmalZusammen',
  exampleSuggestion: null,
};
