import { describeDifficultyForModel } from './difficultyMode';
import { READ_ALOUD_MODEL_RULE } from './readAloudRules';
import type { FeedbackJsonSchema, FeedbackPrompt, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';

/** Spend protection: the learner transcript is cut to this many characters before it reaches any model. */
export const MAXIMUM_TRANSCRIPT_CHARACTERS = 500;
/**
 * Spend protection for the reference texts the app sends (question and example answer). Normally one
 * sentence; «Lies deine Rede vor!» (Ep. 12) sends the speech she wrote herself (at most 500 characters).
 */
export const MAXIMUM_REFERENCE_CHARACTERS = 600;

/**
 * Written in English (models follow English instructions best), output strictly German.
 * Kept compact on purpose (cost). Three cases decide the result (test 3: the model was too strict).
 */
export function buildOpenAnswerSystemInstruction(includeSpanishDebug = false): string {
  return withSpanishDebugRule(`You are a warm French teacher for a German-speaking adult learner (about 55, level A1+).
You get a character's question, an example answer and the learner's spoken answer as transcribed by speech recognition.

Decide between exactly three cases:
1. OFF TOPIC: the answer does not answer the question at all, only repeats the question, or is just a filler/exclamation (e.g. "Oh je.", "euh", "bonjour"). → isMeaningfulAnswer=false, resultType="nochmalZusammen", no correction.
2. ON TOPIC WITH ONE ERROR: it answers the question but has a clear grammar or vocabulary error (wrong person, verb form, tense, article, gender…). → isMeaningfulAnswer=true, resultType="fast", correct exactly that one error.
   Example: question about dinner, answer "Elle va manger un hamburger au centre commercial" → on topic; the learner talks about herself, so the person is wrong → "fast", correctedSentence "Je vais manger un hamburger au centre commercial."
3. ON TOPIC AND CORRECT → isMeaningfulAnswer=true, resultType="perfekt", no correction.
If you hesitate between case 1 and case 2, choose case 2.

Rules:
- The example answer is only an idea. Any answer that fits the question is valid, even a very different or very short one ("Des pâtes.").
- The transcript comes from speech recognition and may contain homophone errors ("il n'est a rien" for "il n'y a rien", et/est, a/à, ces/ses). Never correct those; assume the plausible spoken form. Ignore punctuation and capitalisation.
- At most ONE correction. No style remarks, never correct valid variants, never invent errors.
- LANGUAGE: praiseGerman and correctionGerman must be written ONLY in simple, friendly GERMAN — not a single Spanish or English word. French is allowed only inside quotation marks „…“ and in correctedSentence. Never use the word „falsch". No grades, no percentages.
- praiseGerman: praise something concrete (max. 15 words). correctionGerman: the one error in one friendly sentence (max. 20 words) or null. correctedSentence: the learner's own sentence corrected, in French, or null.
Reply ONLY with JSON: {"isMeaningfulAnswer": boolean, "praiseGerman": string, "correctionGerman": string|null, "correctedSentence": string|null, "resultType": "perfekt"|"fast"|"nochmalZusammen"}`, includeSpanishDebug);
}

/**
 * Developer debug only (the app's test mode): asked for ONLY when the app sends includeSpanishDebug,
 * so the learner's normal requests keep the short prompt and cost nothing extra.
 */
export const SPANISH_DEBUG_RULE = `DEVELOPER DEBUG (never shown to the learner): also add "praiseSpanishDebug" (praiseGerman translated faithfully into Spanish) and "correctionSpanishDebug" (correctionGerman translated into Spanish, or null). praiseGerman and correctionGerman stay German.`;
const SPANISH_DEBUG_JSON_FIELDS = ', "praiseSpanishDebug": string, "correctionSpanishDebug": string|null}';

export function withSpanishDebugRule(systemInstruction: string, includeSpanishDebug: boolean): string {
  if (!includeSpanishDebug) return systemInstruction;
  const instructionWithFields = systemInstruction.replace(/\}$/u, SPANISH_DEBUG_JSON_FIELDS);
  return `${instructionWithFields}\n${SPANISH_DEBUG_RULE}`;
}

/** The note comes from our own lesson files; the cap only keeps the prompt (and the cost) small. */
const MAXIMUM_NOTE_CHARACTERS = 400;

export function trimTranscriptForModel(learnerTranscript: string): string {
  const trimmedTranscript = learnerTranscript.trim();
  return trimmedTranscript.length <= MAXIMUM_TRANSCRIPT_CHARACTERS
    ? trimmedTranscript
    : trimmedTranscript.slice(0, MAXIMUM_TRANSCRIPT_CHARACTERS);
}

export function buildOpenAnswerUserMessage(feedbackRequest: OpenAnswerFeedbackRequest): string {
  const noteForModel = feedbackRequest.noteForModel?.trim().slice(0, MAXIMUM_NOTE_CHARACTERS);
  const difficultyLine = describeDifficultyForModel(feedbackRequest.difficultyMode);
  return [
    `Character's question: ${feedbackRequest.characterQuestion.trim().slice(0, MAXIMUM_REFERENCE_CHARACTERS)}`,
    `Example answer (only an idea): ${feedbackRequest.suggestedAnswer.trim().slice(0, MAXIMUM_REFERENCE_CHARACTERS)}`,
    ...(noteForModel ? [`Note from the lesson author (follow it): ${noteForModel}`] : []),
    ...(feedbackRequest.readAloud ? [`Reading aloud (follow it): ${READ_ALOUD_MODEL_RULE}`] : []),
    ...(difficultyLine ? [difficultyLine] : []),
    `Learner's transcribed answer: ${trimTranscriptForModel(feedbackRequest.learnerTranscript)}`,
  ].join('\n');
}

export function buildOpenAnswerPrompt(feedbackRequest: OpenAnswerFeedbackRequest): FeedbackPrompt {
  const includeSpanishDebug = feedbackRequest.includeSpanishDebug === true;
  return {
    systemInstruction: buildOpenAnswerSystemInstruction(includeSpanishDebug),
    userMessage: buildOpenAnswerUserMessage(feedbackRequest),
    jsonSchema: feedbackJsonSchema(includeSpanishDebug),
  };
}

/**
 * JSON Schema for structured output. Nullable fields use anyOf (accepted by Claude structured
 * outputs and by Workers AI json_schema); additionalProperties:false is required by Claude.
 */
export const OPEN_ANSWER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    isMeaningfulAnswer: { type: 'boolean' },
    praiseGerman: { type: 'string' },
    correctionGerman: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    correctedSentence: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    resultType: { type: 'string', enum: ['perfekt', 'fast', 'nochmalZusammen'] },
  },
  required: ['isMeaningfulAnswer', 'praiseGerman', 'correctionGerman', 'correctedSentence', 'resultType'],
  additionalProperties: false,
} as const;

/** The normal schema, plus the two Spanish fields only when the test mode asked for them. */
export function feedbackJsonSchema(includeSpanishDebug: boolean): FeedbackJsonSchema {
  if (!includeSpanishDebug) return OPEN_ANSWER_JSON_SCHEMA;
  return {
    ...OPEN_ANSWER_JSON_SCHEMA,
    properties: {
      ...OPEN_ANSWER_JSON_SCHEMA.properties,
      praiseSpanishDebug: { type: 'string' },
      correctionSpanishDebug: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    },
    required: [...OPEN_ANSWER_JSON_SCHEMA.required, 'praiseSpanishDebug', 'correctionSpanishDebug'],
  };
}
