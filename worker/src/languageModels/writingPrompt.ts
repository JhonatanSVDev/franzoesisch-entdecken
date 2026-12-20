import { describeDifficultyForModel, type LearnerDifficultyMode } from './difficultyMode';
import type { FeedbackPrompt } from './feedbackLanguageModel';
import { feedbackJsonSchema, withSpanishDebugRule } from './openAnswerPrompt';

/** Spend protection (PRD v6 «Schreiben»): at most this many characters of the learner's text reach any model. */
export const MAXIMUM_WRITTEN_TEXT_CHARACTERS = 300;
/**
 * A longer text keeps its beginning and its end (a formal e-mail: greeting and request first, closing
 * last); the middle is replaced by the marker, which the model is told to ignore.
 */
export const WRITTEN_TEXT_HEAD_CHARACTERS = 200;
export const WRITTEN_TEXT_TAIL_CHARACTERS = MAXIMUM_WRITTEN_TEXT_CHARACTERS - WRITTEN_TEXT_HEAD_CHARACTERS;
export const OMITTED_MIDDLE_MARKER = ' […] ';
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
  /** What to check besides grammar (Ep. 6 L4: formal register); a missing formal greeting or closing is then the only correction. */
  writingCriteria?: string;
  /** Lesson difficulty chosen by the learner (PRD v7 §3.3); absent = normal. */
  difficultyMode?: LearnerDifficultyMode;
  /** Only while the app's test mode is on: the model also translates its German text into Spanish. */
  includeSpanishDebug?: boolean;
}

/**
 * The first 200 and the last 100 characters (code points, so no emoji is cut in half). Idempotent:
 * a text that was already shortened stays the same.
 */
export function trimWrittenTextForModel(learnerText: string): string {
  const characters = Array.from(learnerText.trim());
  if (characters.length <= MAXIMUM_WRITTEN_TEXT_CHARACTERS) return characters.join('');
  if (characters.length === MAXIMUM_WRITTEN_TEXT_CHARACTERS + Array.from(OMITTED_MIDDLE_MARKER).length) {
    const possibleMarker = characters.slice(WRITTEN_TEXT_HEAD_CHARACTERS, WRITTEN_TEXT_HEAD_CHARACTERS + Array.from(OMITTED_MIDDLE_MARKER).length).join('');
    if (possibleMarker === OMITTED_MIDDLE_MARKER) return characters.join('');
  }
  const head = characters.slice(0, WRITTEN_TEXT_HEAD_CHARACTERS).join('');
  const tail = characters.slice(-WRITTEN_TEXT_TAIL_CHARACTERS).join('');
  return `${head}${OMITTED_MIDDLE_MARKER}${tail}`;
}

/** Only when the lesson gives criteria (Ep. 6 L4): they decide the one correction if greeting or closing is missing. */
export function buildWritingCriteriaLine(writingCriteria: string): string {
  return (
    `Writing criteria from the lesson author (check them too): ${writingCriteria} ` +
    'If the text lacks the formal greeting or the formal closing these criteria ask for, that is your ONE correction (resultType "fast"), even if there are other errors: ' +
    'correctionGerman says in one friendly sentence what is missing, correctedSentence is only the missing greeting or closing in French (e.g. "Monsieur," or "Cordialement,").'
  );
}

/**
 * English instructions (models follow them best), learner-facing output only in German. Same JSON
 * shape as the open spoken answer, so validation and the app's feedback card are shared.
 */
export function buildWritingSystemInstruction(includeSpanishDebug = false): string {
  return withSpanishDebugRule(`You are a warm French teacher for a German-speaking adult learner (about 55, level A1+).
The learner TYPED a short French text on a phone for a writing task. You get the task, maybe the message she answers, example answers and her text.

Decide between exactly three cases:
1. UNRELATED: the text does not do the task at all (other topic, random words, only copies the received message, or is not French). → isMeaningfulAnswer=false, resultType="nochmalZusammen", no correction.
2. FITS THE TASK WITH ONE CLEAR ERROR: grammar or vocabulary (verb form, person, article, gender, wrong word, missing word). → isMeaningfulAnswer=true, resultType="fast", correct exactly that one error.
3. FITS THE TASK AND IS CORRECT → isMeaningfulAnswer=true, resultType="perfekt", no correction.
If you hesitate between case 1 and case 2, choose case 2.
If the text contains "${OMITTED_MIDDLE_MARKER.trim()}", the middle of a long text was left out on purpose: never mention or correct that.

Rules:
- The example answers are only ideas. Any content that fits the task is valid (yes or no, other details, very short texts).
- Typing on a phone: NEVER correct accents (missing or wrong), capital letters, punctuation or spaces — also not "a" for "à" or "ou" for "où" ("a bientot", "a demain", "cafe", "tres bien", "j'ai visite" are all fine). Only words, forms and grammar count.
- At most ONE correction. No style remarks, never correct valid variants, never invent errors.
- LANGUAGE: praiseGerman and correctionGerman must be written ONLY in simple, friendly GERMAN — not a single Spanish or English word. French is allowed only inside quotation marks „…“ and in correctedSentence. Never use the word „falsch". No grades, no percentages.
- praiseGerman: praise something concrete in her text (max. 15 words). correctionGerman: the one error in one friendly sentence (max. 20 words) or null. correctedSentence: her sentence that contains the error, corrected, in French, or null.
Reply ONLY with JSON: {"isMeaningfulAnswer": boolean, "praiseGerman": string, "correctionGerman": string|null, "correctedSentence": string|null, "resultType": "perfekt"|"fast"|"nochmalZusammen"}`, includeSpanishDebug);
}

export function buildWritingUserMessage(writingRequest: WritingFeedbackRequest): string {
  const shorten = (contextText: string) => contextText.trim().slice(0, MAXIMUM_CONTEXT_CHARACTERS);
  const noteForModel = writingRequest.noteForModel ? shorten(writingRequest.noteForModel) : '';
  const writingCriteria = writingRequest.writingCriteria ? shorten(writingRequest.writingCriteria) : '';
  const difficultyLine = describeDifficultyForModel(writingRequest.difficultyMode);
  const modelAnswers = writingRequest.modelAnswers.slice(0, 3).map(shorten).filter(Boolean);
  return [
    `Writing task (German): ${shorten(writingRequest.taskGerman)}`,
    ...(writingRequest.receivedMessage ? [`Message she answers: ${shorten(writingRequest.receivedMessage)}`] : []),
    ...(modelAnswers.length > 0 ? [`Example answers (only ideas): ${modelAnswers.join(' | ')}`] : []),
    ...(noteForModel ? [`Note from the lesson author (follow it): ${noteForModel}`] : []),
    ...(writingCriteria ? [buildWritingCriteriaLine(writingCriteria)] : []),
    ...(difficultyLine ? [difficultyLine] : []),
    `Learner's text: ${trimWrittenTextForModel(writingRequest.learnerText)}`,
  ].join('\n');
}

export function buildWritingPrompt(writingRequest: WritingFeedbackRequest): FeedbackPrompt {
  const includeSpanishDebug = writingRequest.includeSpanishDebug === true;
  return {
    systemInstruction: buildWritingSystemInstruction(includeSpanishDebug),
    userMessage: buildWritingUserMessage(writingRequest),
    jsonSchema: feedbackJsonSchema(includeSpanishDebug),
  };
}
