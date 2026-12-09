/**
 * The prompt evaluation cases (spike test 3, plus the «Schreiben» cases of PRD v6). Used by the mocked unit test and by the real-provider
 * evaluation (POST /eval-prompt, run with `npm run eval:prompt`).
 */
import type { ModelFeedbackResultType, OpenAnswerFeedback, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';
import { findNonGermanText } from './germanLanguageCheck';
import type { WritingFeedbackRequest } from './writingPrompt';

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

/** «Schreiben» (PRD v6): Claire's SMS from lesson 2. Same expectations as the spoken cases. */
export const WRITING_EVALUATION_REQUEST: Omit<WritingFeedbackRequest, 'learnerText'> = {
  taskGerman: 'Antworte Claire kurz. Sag Ja oder Nein und bedank dich.',
  receivedMessage: 'Bonsoir Katrin ! Vous voulez prendre un café chez moi demain à 10 h ? Claire',
  modelAnswers: ['Oui, avec plaisir ! Merci, Claire. À demain !', 'Merci beaucoup, mais demain je ne peux pas. Samedi ?'],
  noteForModel: 'A short SMS reply to an invitation for coffee tomorrow at 10. Saying yes or no are both correct; thanking is nice but not required.',
};

/** Ep. 6 L4: a formal e-mail to the landlord, with writing criteria (greeting and closing). */
export const FORMAL_EMAIL_EVALUATION_REQUEST: Omit<WritingFeedbackRequest, 'learnerText'> = {
  taskGerman: 'Schreib Monsieur Garnier eine kurze formelle E-Mail: Du möchtest deine Wohnung bis zum 31. Januar verlängern.',
  modelAnswers: [
    "Objet : Prolongation de ma location\n\nMonsieur,\n\nJe vous écris pour vous demander si je peux rester un mois de plus. Serait-il possible de prolonger ma location jusqu'au 31 janvier ?\n\nJe vous remercie par avance.\n\nCordialement,\nKatrin Weber",
  ],
  noteForModel: 'A short formal e-mail to her landlord: she asks to extend her rental until 31 January. Any meaningful polite e-mail with that content is correct.',
  writingCriteria:
    'Formal register: «vous», a formal greeting such as «Monsieur» or «Bonjour Monsieur», a formal closing such as «Cordialement» or «Bien cordialement»; no «Salut», no «Bisous», no «tu».',
};

export interface WritingEvaluationCase {
  caseName: string;
  learnerText: string;
  expectation: FeedbackExpectation;
  /** Absent = the SMS to Claire (WRITING_EVALUATION_REQUEST). */
  writingRequest?: Omit<WritingFeedbackRequest, 'learnerText'>;
}

export const WRITING_EVALUATION_CASES: readonly WritingEvaluationCase[] = [
  {
    caseName: 'writing: correct',
    learnerText: 'Oui, avec plaisir ! Merci, Claire. À demain !',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'writing: no accents',
    learnerText: 'oui avec plaisir, merci claire, a bientot',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'writing: different valid content',
    learnerText: 'Non merci, demain je travaille. Bonne soirée !',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
  },
  {
    caseName: 'writing: one clear error',
    learnerText: 'Oui, avec plaisir ! Je venir demain. Merci !',
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['fast'], correctedSentenceMustContain: 'viens' },
  },
  {
    caseName: 'writing: unrelated text',
    learnerText: "J'aime le football et la musique.",
    expectation: { isMeaningfulAnswer: false, allowedResultTypes: ['nochmalZusammen'] },
  },
  {
    caseName: 'writing: formal e-mail, complete',
    learnerText: "Monsieur,\n\nSerait-il possible de prolonger ma location jusqu'au 31 janvier ? Je vous remercie par avance.\n\nCordialement,\nKatrin Weber",
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['perfekt'], mustNotCorrect: true },
    writingRequest: FORMAL_EMAIL_EVALUATION_REQUEST,
  },
  {
    caseName: 'writing: formal e-mail without greeting',
    learnerText: "Je voudrais rester un mois de plus. Serait-il possible de prolonger ma location jusqu'au 31 janvier ?\n\nCordialement,\nKatrin Weber",
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['fast'], correctedSentenceMustContain: 'Monsieur' },
    writingRequest: FORMAL_EMAIL_EVALUATION_REQUEST,
  },
  {
    caseName: 'writing: formal e-mail without closing',
    learnerText: "Monsieur,\n\nSerait-il possible de prolonger ma location jusqu'au 31 janvier ? Merci beaucoup.\n\nKatrin Weber",
    expectation: { isMeaningfulAnswer: true, allowedResultTypes: ['fast'], correctedSentenceMustContain: 'ordialement' },
    writingRequest: FORMAL_EMAIL_EVALUATION_REQUEST,
  },
];

export function buildWritingEvaluationRequest(evaluationCase: WritingEvaluationCase): WritingFeedbackRequest {
  return { ...(evaluationCase.writingRequest ?? WRITING_EVALUATION_REQUEST), learnerText: evaluationCase.learnerText };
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
