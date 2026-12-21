/**
 * Deterministic safety rules around the language model. Small models (Workers AI) do not always
 * follow the prompt, so two rules are enforced in code:
 * 1. The learner only repeated the question → fixed friendly answer, no model call (also saves quota).
 * 2. The model "corrected" something that only differs by recognizer homophones
 *    („il n'est a rien" ↔ „il n'y a rien", et/est, a/à, ces/ses …) or only adds words before/after
 *    the learner's sentence (style hint such as adding „ce soir") → the correction is dropped.
 * In addition, a not-meaningful answer always carries the suggested answer as an idea (exampleSuggestion).
 */
import type { OpenAnswerFeedback, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';
import { buildOpenAnswerPrompt } from './openAnswerPrompt';
import { applyReadAloudRules, READ_ALOUD_NOT_UNDERSTOOD_FEEDBACK, READ_ALOUD_PROVIDER_TIMEOUT_MILLISECONDS, readingSimilarity } from './readAloudRules';
import { runLanguageModelChain, type LanguageModelChainLink, type LanguageModelChainOptions, type LanguageModelChainOutcome } from './languageModelChain';

/** Lower case, no accents, apostrophes/hyphens/punctuation → spaces. */
export function splitIntoNormalizedWords(frenchText: string): string[] {
  return frenchText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Words a recognizer confuses because they sound (almost) the same; each group shares one key. */
const HOMOPHONE_GROUPS: readonly (readonly string[])[] = [
  ['et', 'est', 'es', 'ai', 'y', 'e'],
  ['a', 'as', 'ah'],
  ['ces', 'ses', 'sait', 'sais'],
  ['ou', 'houx'],
  ['la', 'las', 'là'],
  ['on', 'ont'],
  ['son', 'sont'],
  ['mes', 'mais', 'met', 'mets'],
  ['vers', 'vert', 'verre', 'ver'],
  ['peu', 'peut', 'peux'],
];

const HOMOPHONE_KEY_BY_WORD = new Map<string, string>();
HOMOPHONE_GROUPS.forEach((homophoneGroup, groupIndex) => {
  for (const groupWord of homophoneGroup) {
    for (const normalizedWord of splitIntoNormalizedWords(groupWord)) HOMOPHONE_KEY_BY_WORD.set(normalizedWord, `#${groupIndex}`);
  }
});

/** The shared key of a normalized word that belongs to a homophone group, or undefined. */
export function homophoneKeyOf(normalizedWord: string): string | undefined {
  return HOMOPHONE_KEY_BY_WORD.get(normalizedWord);
}

function toHomophoneKey(frenchText: string): string {
  return splitIntoNormalizedWords(frenchText)
    .map((normalizedWord) => HOMOPHONE_KEY_BY_WORD.get(normalizedWord) ?? normalizedWord)
    .join(' ');
}

/** True if the two sentences only differ by homophones, punctuation, accents or case. */
export function differsOnlyByRecognizerHomophones(learnerTranscript: string, correctedSentence: string): boolean {
  return toHomophoneKey(learnerTranscript) === toHomophoneKey(correctedSentence);
}

/**
 * True if the corrected sentence is the learner's sentence with words only ADDED before or after it
 * („Ce soir, je vais manger …" for „je vais manger …"): a completion/style hint, not an error.
 * Words missing in the middle (a missing article) are still real errors.
 */
export function onlyAddsWordsAroundAnswer(learnerTranscript: string, correctedSentence: string): boolean {
  const learnerKey = toHomophoneKey(learnerTranscript);
  const correctedKey = toHomophoneKey(correctedSentence);
  return learnerKey !== '' && learnerKey !== correctedKey && ` ${correctedKey} `.includes(` ${learnerKey} `);
}

/** The question without the speaker prefix („Claire : …"). */
function stripSpeakerName(characterQuestion: string): string {
  return characterQuestion.replace(/^[^:]{1,30}\s:\s*/u, '');
}

/** True if (almost) every word of the answer is a word of the question and it covers most of it. */
export function isRepetitionOfQuestion(characterQuestion: string, learnerTranscript: string): boolean {
  const questionWords = splitIntoNormalizedWords(stripSpeakerName(characterQuestion));
  const answerWords = splitIntoNormalizedWords(learnerTranscript);
  if (questionWords.length < 2 || answerWords.length === 0) return false;
  const questionWordSet = new Set(questionWords);
  const answerWordsFromQuestion = answerWords.filter((answerWord) => questionWordSet.has(answerWord)).length;
  const coveredQuestionWords = new Set(answerWords.filter((answerWord) => questionWordSet.has(answerWord))).size;
  return answerWordsFromQuestion / answerWords.length >= 0.85 && coveredQuestionWords / questionWordSet.size >= 0.5;
}

/** Fixed German text (translated for the Spanish debug view by the app). */
export const QUESTION_REPEATED_PRAISE = 'Gut zugehört – genau das war die Frage!';

export function buildQuestionRepeatedFeedback(suggestedAnswer: string): OpenAnswerFeedback {
  return {
    isMeaningfulAnswer: false,
    praiseGerman: QUESTION_REPEATED_PRAISE,
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'nochmalZusammen',
    exampleSuggestion: suggestedAnswer || null,
  };
}

/**
 * Applies rules 2 and 3 to validated model feedback. The example is NOT appended to the model text
 * (that mixed languages in test 3): it goes into exampleSuggestion and the app adds its own sentence.
 */
export function applyOpenAnswerSafetyRules(feedback: OpenAnswerFeedback, feedbackRequest: OpenAnswerFeedbackRequest): OpenAnswerFeedback {
  if (feedback.isMeaningfulAnswer === false) {
    return { ...feedback, exampleSuggestion: feedbackRequest.suggestedAnswer.trim() || null };
  }
  if (
    feedback.isMeaningfulAnswer &&
    feedback.correctedSentence &&
    (differsOnlyByRecognizerHomophones(feedbackRequest.learnerTranscript, feedback.correctedSentence) ||
      // Herausfordernd: a longer sentence around a bare answer is exactly the expected hint.
      (feedbackRequest.difficultyMode !== 'challenging' && onlyAddsWordsAroundAnswer(feedbackRequest.learnerTranscript, feedback.correctedSentence)))
  ) {
    return { ...feedback, correctionGerman: null, correctedSentence: null, resultType: 'perfekt' };
  }
  return feedback;
}

/** Rule 1 (and the read-aloud similarity check) before the chain, rules 2–3 (and the read-aloud rules) after it. languageModelProvider "rules" = answered without a model. */
export async function assessOpenAnswerWithSafetyRules(
  chainLinks: readonly LanguageModelChainLink[],
  feedbackRequest: OpenAnswerFeedbackRequest,
  chainOptions: LanguageModelChainOptions,
): Promise<LanguageModelChainOutcome> {
  if (isRepetitionOfQuestion(feedbackRequest.characterQuestion, feedbackRequest.learnerTranscript)) {
    return {
      feedback: buildQuestionRepeatedFeedback(feedbackRequest.suggestedAnswer.trim()),
      languageModelProvider: 'rules',
      languageModelMs: 0,
      providerFailures: [],
      usedFallbackFeedback: false,
      totalTokenUsage: { inputTokens: 0, outputTokens: 0 },
    };
  }
  // «Lies deine Rede vor!»: a transcript that hardly resembles her text is not evaluated at all.
  if (feedbackRequest.readAloud && readingSimilarity(feedbackRequest.learnerTranscript, feedbackRequest.suggestedAnswer) < feedbackRequest.readAloud.minimumSimilarity) {
    return {
      feedback: READ_ALOUD_NOT_UNDERSTOOD_FEEDBACK,
      languageModelProvider: 'rules',
      languageModelMs: 0,
      providerFailures: [],
      usedFallbackFeedback: false,
      totalTokenUsage: { inputTokens: 0, outputTokens: 0 },
    };
  }
  const effectiveChainOptions = feedbackRequest.readAloud ? { timeoutMilliseconds: READ_ALOUD_PROVIDER_TIMEOUT_MILLISECONDS, ...chainOptions } : chainOptions;
  const chainOutcome = await runLanguageModelChain(chainLinks, buildOpenAnswerPrompt(feedbackRequest), effectiveChainOptions);
  if (chainOutcome.usedFallbackFeedback) return chainOutcome;
  const safeFeedback = applyOpenAnswerSafetyRules(chainOutcome.feedback, feedbackRequest);
  return { ...chainOutcome, feedback: feedbackRequest.readAloud ? applyReadAloudRules(safeFeedback, feedbackRequest) : safeFeedback };
}
