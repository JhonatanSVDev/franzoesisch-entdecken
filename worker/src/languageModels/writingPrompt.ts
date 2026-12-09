import { describeDifficultyForModel, type LearnerDifficultyMode } from './difficultyMode';
import type { FeedbackPrompt } from './feedbackLanguageModel';

/** Spend protection (PRD v6 «Schreiben»): the learner's text is cut to this many characters before any model sees it. */
export const MAXIMUM_WRITTEN_TEXT_CHARACTERS = 300;
const MAXIMUM_CONTEXT_CHARACTERS = 400;

export interface WritingFeedbackRequest {
  /** What the learner was asked to write, in German («Antworte Claire kurz…»). */
  taskGerman: string;
  /** The message the learner answers (SMS from Claire), if any. */
  receivedMessage?: string;
  /** Example answers from the lesson file: only ideas, never the only valid text. */
  modelAnswers: string[];
  learnerText: string;
  noteForModel?: string;
  /** Lesson difficulty chosen by the learner (PRD v7 §3.3); absent = normal. */
  difficultyMode?: LearnerDifficultyMode;
}

export function trimWrittenTextForModel(learnerText: string): string {
  return learnerText.trim().slice(0, MAXIMUM_WRITTEN_TEXT_CHARACTERS);
}

/**
 * English instructions (models follow them best), learner-facing output only in German. Same JSON
 * shape as the open spoken answer, so validation and the app's feedback card are shared.
 */
export function buildWritingSystemInstruction(): string {
  return `You are a warm French teacher for a German-speaking adult learner (about 55, level A1+).
The learner TYPED a short French text on a phone for a writing task. You get the task, maybe the message she answers, example answers and her text.

Decide between exactly three cases:
1. UNRELATED: the text does not do the task at all (other topic, random words, only copies the received message, or is not French). → isMeaningfulAnswer=false, resultType="nochmalZusammen", no correction.
2. FITS THE TASK WITH ONE CLEAR ERROR: grammar or vocabulary (verb form, person, article, gender, wrong word, missing word). → isMeaningfulAnswer=true, resultType="fast", correct exactly that one error.
3. FITS THE TASK AND IS CORRECT → isMeaningfulAnswer=true, resultType="perfekt", no correction.
If you hesitate between case 1 and case 2, choose case 2.

Rules:
- The example answers are only ideas. Any content that fits the task is valid (yes or no, other details, very short texts).
- Typing on a phone: NEVER correct accents (missing or wrong), capital letters, punctuation or spaces — also not "a" for "à" or "ou" for "où" ("a bientot", "a demain", "cafe", "tres bien", "j'ai visite" are all fine). Only words, forms and grammar count.
- At most ONE correction. No style remarks, never correct valid variants, never invent errors.
- LANGUAGE: praiseGerman and correctionGerman must be written ONLY in simple, friendly GERMAN — not a single Spanish or English word. French is allowed only inside quotation marks „…“ and in correctedSentence. Never use the word „falsch". No grades, no percentages.
- praiseGerman: praise something concrete in her text (max. 15 words). correctionGerman: the one error in one friendly sentence (max. 20 words) or null. correctedSentence: her sentence that contains the error, corrected, in French, or null.
Reply ONLY with JSON: {"isMeaningfulAnswer": boolean, "praiseGerman": string, "correctionGerman": string|null, "correctedSentence": string|null, "resultType": "perfekt"|"fast"|"nochmalZusammen"}`;
}

export function buildWritingUserMessage(writingRequest: WritingFeedbackRequest): string {
  const shorten = (contextText: string) => contextText.trim().slice(0, MAXIMUM_CONTEXT_CHARACTERS);
  const noteForModel = writingRequest.noteForModel ? shorten(writingRequest.noteForModel) : '';
  const difficultyLine = describeDifficultyForModel(writingRequest.difficultyMode);
  const modelAnswers = writingRequest.modelAnswers.slice(0, 3).map(shorten).filter(Boolean);
  return [
    `Writing task (German): ${shorten(writingRequest.taskGerman)}`,
    ...(writingRequest.receivedMessage ? [`Message she answers: ${shorten(writingRequest.receivedMessage)}`] : []),
    ...(modelAnswers.length > 0 ? [`Example answers (only ideas): ${modelAnswers.join(' | ')}`] : []),
    ...(noteForModel ? [`Note from the lesson author (follow it): ${noteForModel}`] : []),
    ...(difficultyLine ? [difficultyLine] : []),
    `Learner's text: ${trimWrittenTextForModel(writingRequest.learnerText)}`,
  ].join('\n');
}

export function buildWritingPrompt(writingRequest: WritingFeedbackRequest): FeedbackPrompt {
  return { systemInstruction: buildWritingSystemInstruction(), userMessage: buildWritingUserMessage(writingRequest) };
}
