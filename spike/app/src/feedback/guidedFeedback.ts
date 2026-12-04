import type { GuidedSentenceResult } from '../scoring/resultMapping';
import { selectFeedback, type EvaluationMode, type SelectedFeedback } from './feedbackTemplates';

/**
 * Bridges a scored attempt to the reviewed templates (selectFeedback, used unchanged).
 * attemptNumber is 1-based and counted per sentence and exercise (sentencePracticeStore).
 */
export function chooseGuidedFeedback(
  guidedResult: GuidedSentenceResult,
  evaluationMode: EvaluationMode,
  attemptNumber: number,
  lastUsedTemplateNumber: number | null,
  randomNumberGenerator: () => number = Math.random,
): SelectedFeedback {
  return selectFeedback(
    {
      resultType: guidedResult.resultType,
      evaluationMode,
      attemptNumber,
      correctlySpokenWords: guidedResult.correctlySpokenWords,
      wordToImprove: guidedResult.wordToImprove,
      lastUsedTemplateNumber,
    },
    randomNumberGenerator,
  );
}
