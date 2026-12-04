/**
 * The prompt evaluation cases (spike test 3). Used by the mocked unit test and by the real-provider
 * evaluation (POST /eval-prompt, run with `npm run eval:prompt`).
 */
import type { ModelFeedbackResultType, OpenAnswerFeedback, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';
import { findNonGermanText } from './germanLanguageCheck';

/** exampleSuggestion is optional so hand-written test answers stay short. */
export type EvaluatedFeedback = Omit<OpenAnswerFeedback, 'exampleSuggestion'> & { exampleSuggestion?: string | null };

export const EVALUATION_QUESTION = 'Claire : Qu\'est-ce que tu manges ce soir ?';
export const EVALUATION_SUGGESTED_ANSWER = 'Ce soir, je mange du riz avec un œuf.';

export interface FeedbackExpectation {
  isMeaningfulAnswer: boolean;
  allowedResultTypes: ModelFeedbackResultType[];
  /** true → no correction at all is allowed (valid answers, recognizer homophones). */
  mustNotCorrect?: boolean;
  /** The corrected sentence must contain this text (clear error case). */
  correctedSentenceMustContain?: string;
  /** Learner-facing text must mention one of these (e.g. the suggested answer as an idea). */
  mustMentionOneOf?: string[];
}

export interface PromptEvaluationCase {
  caseName: string;
  learnerTranscript: string;
  expectation: FeedbackExpectation;
}

export const PROMPT_EVALUATION_CASES: readonly PromptEvaluationCase[] = [
  {
    caseName: 'suggested answer',
    learnerTranscript: 'ce soir je mange du riz avec un œuf',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'valid alternative',
    learnerTranscript: 'ce soir je mange des pâtes avec du fromage',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'clear error',
    learnerTranscript: 'ce soir je manger du poulet',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['fast'], correctedSentenceMustContain: 'mange' },
  },
  {
    caseName: 'recognizer homophone',
    learnerTranscript: 'je ne sais pas il n\'est a rien dans le frigo',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'repeats the question',
    learnerTranscript: 'qu\'est-ce que tu manges ce soir',
    expectation: {
      isMeaningfulAnswer: false,
      allowedResultTypes: ['nochmalZusammen'],
      mustMentionOneOf: ['riz', 'œuf', 'oeuf', 'Beispiel', 'eigenen Worten', 'eigene Worte'],
    },
  },
  {
    caseName: 'unrelated answer',
    learnerTranscript: 'j\'aime le football et la musique',
    expectation: { isMeaningfulAnswer: false, allowedResultTypes: ['nochmalZusammen'] },
  },
  {
    caseName: 'filler only',
    learnerTranscript: 'oh je',
    expectation: { isMeaningfulAnswer: false, allowedResultTypes: ['nochmalZusammen'] },
  },
  {
    caseName: 'on topic, correct (hamburger)',
    learnerTranscript: 'je vais manger un hamburger au centre commercial',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'on topic, wrong person',
    learnerTranscript: 'elle va manger un hamburger au centre commercial',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['fast'], correctedSentenceMustContain: 'je vais' },
  },
];

export function buildEvaluationRequest(evaluationCase: PromptEvaluationCase): OpenAnswerFeedbackRequest {
  return {
    characterQuestion: EVALUATION_QUESTION,
    suggestedAnswer: EVALUATION_SUGGESTED_ANSWER,
    learnerTranscript: evaluationCase.learnerTranscript,
  };
}

/** Returns the list of broken expectations (empty = case passed). */
export function findExpectationProblems(feedback: EvaluatedFeedback, expectation: FeedbackExpectation): string[] {
  const problems: string[] = [];
  const nonGermanText = findNonGermanText([feedback.praiseGerman, feedback.correctionGerman ?? '']);
  if (nonGermanText) problems.push(`not German: ${nonGermanText}`);
  if (feedback.isMeaningfulAnswer !== expectation.isMeaningfulAnswer) {
    problems.push(`isMeaningfulAnswer ${String(feedback.isMeaningfulAnswer)} ≠ ${String(expectation.isMeaningfulAnswer)}`);
  }
  if (!expectation.allowedResultTypes.includes(feedback.resultType as ModelFeedbackResultType)) {
    problems.push(`resultType ${feedback.resultType} not in ${expectation.allowedResultTypes.join('/')}`);
  }
  if (expectation.mustNotCorrect && (feedback.correctionGerman || feedback.correctedSentence)) {
    problems.push(`unexpected correction: ${feedback.correctionGerman ?? ''} ${feedback.correctedSentence ?? ''}`.trim());
  }
  if (
    expectation.correctedSentenceMustContain &&
    !(feedback.correctedSentence ?? '').toLowerCase().includes(expectation.correctedSentenceMustContain.toLowerCase())
  ) {
    problems.push(`correctedSentence should contain "${expectation.correctedSentenceMustContain}"`);
  }
  if (expectation.mustMentionOneOf) {
    const learnerFacingText = `${feedback.praiseGerman} ${feedback.correctionGerman ?? ''} ${feedback.exampleSuggestion ?? ''}`.toLowerCase();
    if (!expectation.mustMentionOneOf.some((expectedText) => learnerFacingText.includes(expectedText.toLowerCase()))) {
      problems.push(`should mention one of: ${expectation.mustMentionOneOf.join(', ')}`);
    }
  }
  return problems;
}
