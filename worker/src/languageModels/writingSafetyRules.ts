/**
 * Deterministic rules around the model for written texts (PRD v6 «Schreiben»):
 * 1. The learner only copied the received message → fixed friendly answer, no model call.
 * 2. The model "corrected" only accents, capital letters or punctuation (typing on a phone) → the
 *    correction is dropped — a/à and ou/où included («a bientot» is understood; tested on the phone).
 * 3. A text that does not fit the task always carries the first model answer as an idea.
 */
import type { OpenAnswerFeedback } from './feedbackLanguageModel';
import { runLanguageModelChain, type LanguageModelChainLink, type LanguageModelChainOptions, type LanguageModelChainOutcome } from './languageModelChain';
import { NEUTRAL_FALLBACK_FEEDBACK } from './validateOpenAnswerFeedback';
import { isRepetitionOfQuestion } from './openAnswerSafetyRules';
import { buildWritingPrompt, trimWrittenTextForModel, type WritingFeedbackRequest } from './writingPrompt';

function removeAccents(frenchWord: string): string {
  return frenchWord.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
}

/** Lower case, punctuation and apostrophes as separators, no accents. */
export function toTypingKey(frenchText: string): string {
  return frenchText
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}0-9]+/u)
    .filter(Boolean)
    .map(removeAccents)
    .join(' ');
}

/**
 * True if the corrected sentence is (part of) the learner's text once accents, case and punctuation
 * are ignored: then the "correction" was only a typing detail.
 */
export function differsOnlyByTypingDetails(learnerText: string, correctedSentence: string): boolean {
  const correctedKey = toTypingKey(correctedSentence);
  return correctedKey !== '' && ` ${toTypingKey(learnerText)} `.includes(` ${correctedKey} `);
}

/** Fixed German text (translated for the Spanish debug view by the app). */
export const MESSAGE_COPIED_PRAISE = 'Gut gelesen! Schreib jetzt deine eigene Antwort.';

function buildMessageCopiedFeedback(exampleAnswer: string | null): OpenAnswerFeedback {
  return {
    isMeaningfulAnswer: false,
    praiseGerman: MESSAGE_COPIED_PRAISE,
    correctionGerman: null,
    correctedSentence: null,
    resultType: 'nochmalZusammen',
    exampleSuggestion: exampleAnswer,
  };
}

function firstModelAnswer(writingRequest: WritingFeedbackRequest): string | null {
  return writingRequest.modelAnswers.find((modelAnswer) => modelAnswer.trim() !== '')?.trim() ?? null;
}

export function applyWritingSafetyRules(feedback: OpenAnswerFeedback, writingRequest: WritingFeedbackRequest): OpenAnswerFeedback {
  if (feedback.isMeaningfulAnswer === false) return { ...feedback, exampleSuggestion: firstModelAnswer(writingRequest) };
  if (feedback.isMeaningfulAnswer && feedback.correctedSentence && differsOnlyByTypingDetails(writingRequest.learnerText, feedback.correctedSentence)) {
    return { ...feedback, correctionGerman: null, correctedSentence: null, resultType: 'perfekt' };
  }
  return feedback;
}

/**
 * Time per model for a written text. Longer than for speaking (4 s): the prompt carries the task,
 * the model answers and the criteria, and Workers AI needs 2–4.5 s for a formal e-mail (measured on
 * 10 Dec 2026: 1 of 6 calls went past 4 s and fell back to the neutral praise). The app waits 12 s.
 */
export const WRITING_PROVIDER_TIMEOUT_MILLISECONDS = 9000;

/** The neutral fallback, worded for writing («geschrieben»), not for speaking. */
export const WRITING_FALLBACK_FEEDBACK: OpenAnswerFeedback = {
  ...NEUTRAL_FALLBACK_FEEDBACK,
  praiseGerman: 'Schön, dass du auf Französisch geschrieben hast! Jeder Text bringt dich weiter.',
};

/** Rule 1 before the chain, rules 2–3 after it. languageModelProvider "rules" = answered without a model. */
export async function assessWritingWithSafetyRules(
  chainLinks: readonly LanguageModelChainLink[],
  writingRequest: WritingFeedbackRequest,
  chainOptions: LanguageModelChainOptions,
): Promise<LanguageModelChainOutcome> {
  const trimmedRequest = { ...writingRequest, learnerText: trimWrittenTextForModel(writingRequest.learnerText) };
  if (trimmedRequest.receivedMessage && isRepetitionOfQuestion(trimmedRequest.receivedMessage, trimmedRequest.learnerText)) {
    return {
      feedback: buildMessageCopiedFeedback(firstModelAnswer(trimmedRequest)),
      languageModelProvider: 'rules',
      languageModelMs: 0,
      providerFailures: [],
      usedFallbackFeedback: false,
      totalTokenUsage: { inputTokens: 0, outputTokens: 0 },
    };
  }
  const chainOutcome = await runLanguageModelChain(chainLinks, buildWritingPrompt(trimmedRequest), {
    timeoutMilliseconds: WRITING_PROVIDER_TIMEOUT_MILLISECONDS,
    ...chainOptions,
  });
  if (chainOutcome.usedFallbackFeedback) return { ...chainOutcome, feedback: WRITING_FALLBACK_FEEDBACK };
  return { ...chainOutcome, feedback: applyWritingSafetyRules(chainOutcome.feedback, trimmedRequest) };
}
