import type { FeedbackLanguage, ModelFeedbackResultType, OpenAnswerFeedback } from './feedbackLanguageModel';

const VALID_RESULT_TYPES: readonly ModelFeedbackResultType[] = ['perfekt', 'fast', 'nochmalZusammen'];

export type FeedbackValidationResult =
  | { isValid: true; feedback: OpenAnswerFeedback }
  | { isValid: false; validationProblem: string };

function readOptionalText(candidateValue: unknown): string | null | undefined {
  if (candidateValue === null || candidateValue === undefined) return null;
  if (typeof candidateValue !== 'string') return undefined; // wrong type
  const trimmedText = candidateValue.trim();
  return trimmedText === '' || trimmedText.toLowerCase() === 'null' ? null : trimmedText;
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
    return { isValid: false, validationProblem: 'not an object' };
  }
  const feedbackFields = candidateFeedback as Record<string, unknown>;

  if (typeof feedbackFields.isMeaningfulAnswer !== 'boolean') {
    return { isValid: false, validationProblem: 'isMeaningfulAnswer must be boolean' };
  }
  if (typeof feedbackFields.praiseGerman !== 'string' || feedbackFields.praiseGerman.trim() === '') {
    return { isValid: false, validationProblem: 'praiseGerman must be a non-empty string' };
  }
  const correctionGerman = readOptionalText(feedbackFields.correctionGerman);
  const correctedSentence = readOptionalText(feedbackFields.correctedSentence);
  if (correctionGerman === undefined) return { isValid: false, validationProblem: 'correctionGerman must be string or null' };
  if (correctedSentence === undefined) return { isValid: false, validationProblem: 'correctedSentence must be string or null' };
  if (!VALID_RESULT_TYPES.includes(feedbackFields.resultType as ModelFeedbackResultType)) {
    return { isValid: false, validationProblem: `resultType must be one of ${VALID_RESULT_TYPES.join(', ')}` };
  }

  const learnerFacingText = [feedbackFields.praiseGerman, correctionGerman ?? ''].join(' ');
  if (/\bfalsch|\bincorrect/i.test(learnerFacingText)) {
    return { isValid: false, validationProblem: 'learner-facing text contains „falsch"' };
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

  return {
    isValid: true,
    feedback: {
      isMeaningfulAnswer,
      praiseGerman: feedbackFields.praiseGerman.trim(),
      correctionGerman: finalCorrection,
      correctedSentence: finalCorrectedSentence,
      resultType,
    },
  };
}

/**
 * Used whenever every language model failed or answered invalid JSON. It praises the effort without
 * judging the content: resultType "neutral" and isMeaningfulAnswer null, so the app shows no label.
 */
export const NEUTRAL_FALLBACK_FEEDBACK: Record<FeedbackLanguage, OpenAnswerFeedback> = {
  de: {
    isMeaningfulAnswer: null,
    praiseGerman: 'Schön, dass du auf Französisch geantwortet hast! Jedes Sprechen bringt dich weiter.',
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'neutral',
  },
  es: {
    isMeaningfulAnswer: null,
    praiseGerman: '¡Qué bien que hayas respondido en francés! Cada vez que hablas, avanzas.',
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'neutral',
  },
};

export const NOTHING_HEARD_FEEDBACK: Record<FeedbackLanguage, OpenAnswerFeedback> = {
  de: {
    isMeaningfulAnswer: false,
    praiseGerman: 'Ich habe dich leider nicht gut gehört. Versuch es gern noch einmal – ganz in Ruhe!',
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'nochmalZusammen',
  },
  es: {
    isMeaningfulAnswer: false,
    praiseGerman: 'No te he oído bien. Inténtalo otra vez, con calma.',
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'nochmalZusammen',
  },
};
