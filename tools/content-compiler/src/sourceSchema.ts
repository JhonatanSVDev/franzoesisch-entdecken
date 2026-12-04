/**
 * Schema of the hand-written source files (content/episodes/<episode>/*.yaml).
 * French texts are written with the script markup; ids are short and local to the lesson
 * (the compiler prefixes them with the lesson id, so they only need to be unique per lesson).
 */
import { z } from 'zod';

const localIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'usa solo minúsculas, números y guiones, p. ej. "la-voisine"');
const markedFrenchSchema = z.string().min(1, 'el texto francés no puede estar vacío');
const germanTextSchema = z.string().min(1, 'el texto alemán no puede estar vacío');

const choiceSourceFields = {
  options: z.array(z.string().min(1)).min(2, 'hacen falta al menos 2 opciones'),
  correctOption: z.number().int().min(0),
};

export const satzBauenSourceSchema = z.strictObject({
  type: z.literal('satzBauen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  blocks: z.array(z.string().min(1)).min(2),
  solution: markedFrenchSchema,
});
export const multipleChoiceSourceSchema = z.strictObject({
  type: z.literal('multipleChoice'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  items: z.array(z.strictObject({ prompt: markedFrenchSchema, ...choiceSourceFields })).min(1),
});
export const zuordnenSourceSchema = z.strictObject({
  type: z.literal('zuordnen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  pairs: z.array(z.strictObject({ left: z.string().min(1), right: z.string().min(1) })).min(2),
});
export const hoerenUndWaehlenSourceSchema = z.strictObject({
  type: z.literal('hoerenUndWaehlen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  speaker: z.string().optional(),
  items: z.array(z.strictObject({ audioText: markedFrenchSchema, ...choiceSourceFields })).min(1),
});
export const sprechenChallengeSourceSchema = z.strictObject({
  type: z.literal('sprechen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  suggestedAnswer: markedFrenchSchema,
  requiredWords: z.array(z.string().min(1)).default([]),
});

const miniGameSourceSchema = z.discriminatedUnion('type', [satzBauenSourceSchema, multipleChoiceSourceSchema, zuordnenSourceSchema, hoerenUndWaehlenSourceSchema]);
const challengeItemSourceSchema = z.discriminatedUnion('type', [
  satzBauenSourceSchema,
  multipleChoiceSourceSchema,
  zuordnenSourceSchema,
  hoerenUndWaehlenSourceSchema,
  sprechenChallengeSourceSchema,
]);

const speakingSourceSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('nachsprechen'),
    id: localIdSchema,
    instructionGerman: germanTextSchema,
    sentence: markedFrenchSchema,
    german: germanTextSchema.optional(),
    speaker: z.string().default('katrin'),
  }),
  z.strictObject({
    type: z.literal('katrinsSatz'),
    id: localIdSchema,
    instructionGerman: germanTextSchema,
    acceptedAnswers: z.array(z.string().min(1)).min(1, 'katrinsSatz necesita al menos una respuesta en "acceptedAnswers"'),
    requiredWords: z.array(z.string().min(1)).default([]),
    openEvaluation: z.boolean().default(false),
  }),
  z.strictObject({
    type: z.literal('freieAntwort'),
    id: localIdSchema,
    instructionGerman: germanTextSchema,
    speaker: z.string(),
    question: markedFrenchSchema,
    suggestedAnswer: markedFrenchSchema,
    validExamples: z.array(z.string().min(1)).min(1, 'freieAntwort necesita al menos un ejemplo en "validExamples"'),
    noteForModel: z.string().min(1).optional(),
  }),
]);

export const lessonSourceSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().min(1),
  titleGerman: germanTextSchema,
  goalGerman: germanTextSchema,
  skippableWithChallenge: z.boolean().default(false),
  scene: z.strictObject({ illustration: localIdSchema, description: z.string().min(1) }),
  vocabulary: z.array(z.strictObject({ id: localIdSchema, french: markedFrenchSchema, german: germanTextSchema, example: markedFrenchSchema })),
  dialogue: z.array(z.strictObject({ line: z.string().min(1), german: germanTextSchema })),
  microExplanation: z.strictObject({ titleGerman: germanTextSchema, bodyGerman: germanTextSchema }),
  speaking: z.array(speakingSourceSchema).min(1, 'cada lección necesita al menos un ejercicio de habla'),
  miniGame: miniGameSourceSchema,
  canDoChallenge: z.array(challengeItemSourceSchema).default([]),
});
export type LessonSource = z.infer<typeof lessonSourceSchema>;
export type MiniGameSource = z.infer<typeof miniGameSourceSchema>;
export type ChallengeItemSource = z.infer<typeof challengeItemSourceSchema>;

export const episodeSourceSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().min(1),
  titleFrench: z.string().min(1),
  titleGerman: germanTextSchema,
  lessonFiles: z.array(z.string().regex(/\.ya?ml$/)).min(1),
  closingCanDoGerman: germanTextSchema,
  aiPractice: z.strictObject({ promptGerman: germanTextSchema, tipGerman: germanTextSchema }),
});
export type EpisodeSource = z.infer<typeof episodeSourceSchema>;

export const charactersSourceSchema = z.array(
  z.strictObject({ id: z.string().regex(/^[a-z]+$/), displayName: z.string().min(1), voiceName: z.string().regex(/^fr-FR-[A-Za-z]+Neural$/) }),
);
