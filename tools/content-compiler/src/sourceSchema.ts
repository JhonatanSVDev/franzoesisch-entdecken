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
  /** trainDeparture: the options are departure times («11:02») shown as rows of a departure board. */
  optionStyle: z.enum(['trainDeparture']).optional(),
  items: z.array(z.strictObject({ audioText: markedFrenchSchema, ...choiceSourceFields })).min(1),
});
export const sprechenChallengeSourceSchema = z.strictObject({
  type: z.literal('sprechen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  suggestedAnswer: markedFrenchSchema,
  requiredWords: z.array(z.string().min(1)).default([]),
});

/** Sort items into categories; every item names its category exactly as written in "categories". */
export const kategorisierenSourceSchema = z.strictObject({
  type: z.literal('kategorisieren'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  categories: z.array(z.string().min(1)).min(2, 'kategorisieren necesita al menos 2 categorías'),
  items: z.array(z.strictObject({ text: z.string().min(1), category: z.string().min(1) })).min(2),
});
/** Sentences written in the right order; the app shuffles them. */
export const reihenfolgeSourceSchema = z.strictObject({
  type: z.literal('reihenfolge'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  sentencesInOrder: z.array(markedFrenchSchema).min(3, 'reihenfolge necesita al menos 3 frases'),
});
/**
 * «Hör und tipp!». spelling: "answer" is spelled out letter by letter. phoneNumber: "answer" holds the
 * digits as written ("04 78 12 34 56") and "audioText" how it is said (in pairs).
 */
export const hoerUndTippSourceSchema = z.strictObject({
  type: z.literal('hoerUndTipp'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  speaker: z.string().optional(),
  items: z
    .array(
      z.strictObject({
        kind: z.enum(['spelling', 'phoneNumber']).default('spelling'),
        answer: z.string().min(1),
        audioText: markedFrenchSchema.optional(),
        challengeOnly: z.boolean().default(false),
      }),
    )
    .min(1),
});

const miniGameSourceSchema = z.discriminatedUnion('type', [
  satzBauenSourceSchema,
  multipleChoiceSourceSchema,
  zuordnenSourceSchema,
  hoerenUndWaehlenSourceSchema,
  kategorisierenSourceSchema,
  reihenfolgeSourceSchema,
  hoerUndTippSourceSchema,
]);
const challengeItemSourceSchema = z.discriminatedUnion('type', [
  satzBauenSourceSchema,
  multipleChoiceSourceSchema,
  zuordnenSourceSchema,
  hoerenUndWaehlenSourceSchema,
  kategorisierenSourceSchema,
  reihenfolgeSourceSchema,
  hoerUndTippSourceSchema,
  sprechenChallengeSourceSchema,
]);

export const nachsprechenSourceSchema = z.strictObject({
  type: z.literal('nachsprechen'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  sentence: markedFrenchSchema,
  german: germanTextSchema.optional(),
  speaker: z.string().default('katrin'),
});
export const katrinsSatzSourceSchema = z.strictObject({
  type: z.literal('katrinsSatz'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  acceptedAnswers: z.array(z.string().min(1)).min(1, 'katrinsSatz necesita al menos una respuesta en "acceptedAnswers"'),
  requiredWords: z.array(z.string().min(1)).default([]),
  openEvaluation: z.boolean().default(false),
  /** "reference": judged like Nachsprechen against the single accepted answer (spelling). */
  evaluation: z.literal('reference').optional(),
});
export const freieAntwortSourceSchema = z.strictObject({
  type: z.literal('freieAntwort'),
  id: localIdSchema,
  instructionGerman: germanTextSchema,
  speaker: z.string(),
  question: markedFrenchSchema,
  suggestedAnswer: markedFrenchSchema,
  validExamples: z.array(z.string().min(1)).min(1, 'freieAntwort necesita al menos un ejemplo en "validExamples"'),
  noteForModel: z.string().min(1).optional(),
});

const speakingSourceSchema = z.discriminatedUnion('type', [nachsprechenSourceSchema, katrinsSatzSourceSchema, freieAntwortSourceSchema]);

/** PRD v6: the correct answer is written first; the app shuffles the options. */
const correctFirstOptionsSchema = z.array(z.string().min(1)).min(2, 'hacen falta al menos 2 opciones (la correcta primero)');

export const comprehensionQuestionSourceSchema = z.strictObject({
  id: localIdSchema,
  questionGerman: germanTextSchema,
  options: correctFirstOptionsSchema,
  /** Extra question for «Herausfordernd» only (PRD v7 §3.3). */
  challengeOnly: z.boolean().default(false),
});

const hoerenZuerstSourceSchema = z.strictObject({
  instructionGerman: germanTextSchema.default('Hör dir das Gespräch an. Noch ohne Text!'),
  questions: z.array(comprehensionQuestionSourceSchema).min(1, 'hoerenZuerst necesita al menos una pregunta'),
});

export const gapExerciseSourceSchema = z.strictObject({
  id: localIdSchema,
  instructionGerman: germanTextSchema.default('Ergänze den Satz.'),
  sentence: z.string().includes('___', { message: 'la frase necesita el hueco "___"' }),
  options: correctFirstOptionsSchema,
});

const readingDocumentSourceFields = {
  titleGerman: germanTextSchema,
  introGerman: germanTextSchema,
  documentType: z.enum(
    [
      'notice',
      'chalkboard',
      'message',
      'departureBoard',
      'medicinePackage',
      'doctorAdvice',
      'menu',
      'receipt',
      'eventProgram',
      'email',
      'recipe',
      'weatherForecast',
      'infoPanel',
      'handwrittenCard',
      'newspaperClipping',
      'priceTable',
      'groupChat',
      'inventoryReport',
    ],
    {
      message:
        'documentType: notice (aviso), chalkboard (pizarra), message (SMS), departureBoard (panel de salidas), medicinePackage (envase), doctorAdvice (hoja del médico), menu (carta), receipt (cuenta), eventProgram (programa), email, recipe (receta), weatherForecast (previsión del tiempo), infoPanel (panel turístico), handwrittenCard (postal o tarjeta a mano), newspaperClipping (recorte de periódico), priceTable (tabla de precios), groupChat (chat de grupo) o inventoryReport (acta de état des lieux)',
    },
  ),
  senderName: z.string().min(1).optional(),
  /** E-mail only. */
  subject: z.string().min(1).optional(),
  /** The document exactly as written, line by line (block scalar "|"). Not for a group chat. */
  document: z.string().min(1).optional(),
  /** documentType "groupChat" only: the header and every message with its sender, instead of "document". */
  groupChat: z
    .strictObject({
      groupName: z.string().min(1),
      memberCount: z.number().int().min(2),
      messages: z.array(z.strictObject({ sender: z.string().min(1), text: z.string().min(1) })).min(1),
    })
    .optional(),
  glossary: z
    .array(
      z.strictObject({
        id: localIdSchema,
        french: z.string().min(1),
        german: germanTextSchema,
      }),
    )
    .default([]),
};
/** A document without questions: the epilogue of a season. */
export const readingDocumentSourceSchema = z.strictObject(readingDocumentSourceFields);
export type ReadingDocumentSource = z.infer<typeof readingDocumentSourceSchema>;

export const lesenSourceSchema = z.strictObject({
  ...readingDocumentSourceFields,
  questions: z.array(comprehensionQuestionSourceSchema).min(1, 'lesen necesita al menos una pregunta'),
  noteGerman: germanTextSchema.optional(),
  /** «Gut zu wissen» card after the questions («Nota cultural en la app» in the scripts). */
  culturalNoteGerman: germanTextSchema.optional(),
});

/** Where she writes; absent = a message (SMS). */
const writingFormSourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('webForm'),
    formTitle: z.string().min(1),
    fixedFields: z.array(z.strictObject({ label: z.string().min(1), value: z.string().min(1) })).default([]),
    textFieldLabel: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal('review'),
    formTitle: z.string().min(1),
    starCount: z.number().int().min(1).max(5),
    titleFieldLabel: z.string().min(1),
    textFieldLabel: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal('formalEmail'),
    recipientName: z.string().min(1),
    subjectFieldLabel: z.string().min(1),
  }),
  z.strictObject({
    kind: z.literal('groupChat'),
    groupName: z.string().min(1),
    memberCount: z.number().int().min(2),
  }),
  z.strictObject({
    kind: z.literal('card'),
    cardStyle: z.enum(['greetingCard', 'postcard'], { message: 'cardStyle: greetingCard (tarjeta) o postcard (postal)' }),
  }),
  z.strictObject({ kind: z.literal('diary') }),
  z.strictObject({
    kind: z.literal('speech'),
    /** «Lies deine Rede vor!» after the written check. */
    readAloud: z.boolean().default(false),
  }),
]);

const schreibenSourceSchema = z.strictObject({
  id: localIdSchema,
  titleGerman: germanTextSchema,
  introGerman: germanTextSchema.optional(),
  form: writingFormSourceSchema.optional(),
  tipGerman: germanTextSchema.optional(),
  receivedMessage: z.strictObject({ from: z.string().min(1), text: markedFrenchSchema }).optional(),
  taskGerman: germanTextSchema,
  modelAnswers: z.array(z.string().min(1)).min(1, 'schreiben necesita al menos una respuesta modelo'),
  helpBlocks: z.array(z.string().min(1)).default([]),
  noteForModel: z.string().min(1).optional(),
  /** Sent to /assess-writing: what the model must check (formal register…). */
  writingCriteria: z.string().min(1).max(400, 'writingCriteria: máximo 400 caracteres (el Worker no lee más)').optional(),
});

export const lessonSourceSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().min(1),
  titleGerman: germanTextSchema,
  goalGerman: germanTextSchema,
  skippableWithChallenge: z.boolean().default(false),
  scene: z.strictObject({
    illustration: localIdSchema,
    description: z.string().min(1),
  }),
  hoerenZuerst: hoerenZuerstSourceSchema.optional(),
  vocabularySituationGerman: germanTextSchema,
  vocabulary: z.array(
    z.strictObject({
      id: localIdSchema,
      french: markedFrenchSchema,
      german: germanTextSchema,
      example: markedFrenchSchema,
    }),
  ),
  dialogue: z.array(
    z.strictObject({
      line: z.string().min(1),
      german: germanTextSchema,
      /** Voice message or phone call: band-pass filter and a beep before and after. */
      audioEffect: z.enum(['phone'], { message: 'audioEffect: phone' }).optional(),
    }),
  ),
  microExplanation: z.strictObject({
    titleGerman: germanTextSchema,
    situationGerman: germanTextSchema,
    bodyGerman: germanTextSchema,
  }),
  kurzGeuebt: z.array(gapExerciseSourceSchema).default([]),
  speaking: z.array(speakingSourceSchema).min(1, 'cada lección necesita al menos un ejercicio de habla'),
  lesen: lesenSourceSchema.optional(),
  schreiben: schreibenSourceSchema.optional(),
  miniGame: miniGameSourceSchema,
  canDoChallenge: z.array(challengeItemSourceSchema).default([]),
});
export type LessonSource = z.infer<typeof lessonSourceSchema>;
export type LesenSource = z.infer<typeof lesenSourceSchema>;
export type MiniGameSource = z.infer<typeof miniGameSourceSchema>;
export type ChallengeItemSource = z.infer<typeof challengeItemSourceSchema>;
export type SpeakingSource = z.infer<typeof speakingSourceSchema>;
export type GapExerciseSource = z.infer<typeof gapExerciseSourceSchema>;

export const episodeSourceSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().min(1),
  titleFrench: z.string().min(1),
  titleGerman: germanTextSchema,
  /**
   * PRD v7.1 7.2: "draft" until a native speaker reviewed the script. Drafts are compiled and
   * validated, playable in the development build only, and never get published audio.
   */
  status: z.enum(['draft', 'published'], {
    message: 'status: draft (guion sin revisar; solo build de desarrollo, sin audio) o published',
  }),
  /** PRD v7 3.3: shown as «Aufwärmen»; one short challenge marks the whole episode as done. */
  isWarmUp: z.boolean().default(false),
  /** PRD v7 6.3: "light" = dialogues carry only liaisons; cards and Nachsprechen keep the full markup. */
  markupStyle: z
    .enum(['full', 'light'], {
      message: 'markupStyle: full (todo marcado) o light (diálogos solo con liaisons)',
    })
    .default('full'),
  lessonFiles: z.array(z.string().regex(/\.ya?ml$/)).min(1),
  closingCanDoGerman: germanTextSchema,
  nextEpisodeTeaserGerman: germanTextSchema.optional(),
  aiPractice: z.strictObject({
    promptGerman: germanTextSchema,
    tipGerman: germanTextSchema,
  }),
  /** Last episode of a season: one or more documents she reads after the closing, without questions. */
  epilogue: z.union([readingDocumentSourceSchema, z.array(readingDocumentSourceSchema).min(1)]).optional(),
  /** Last episode of a season: text of the season-end screen. */
  seasonFinaleGerman: germanTextSchema.optional(),
});
export type EpisodeSource = z.infer<typeof episodeSourceSchema>;

export const levelSourceSchema = z.enum(['A2', 'A2+', 'B1'], {
  message: 'level: A2, A2+ o B1',
});

/** content/seasons.yaml: every season with all its episodes, published or still to come. */
export const seasonsSourceSchema = z.strictObject({
  seasons: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]+$/),
        order: z.number().int().min(1),
        titleGerman: germanTextSchema,
        episodes: z
          .array(
            z.strictObject({
              order: z.number().int().min(1),
              id: z.string().regex(/^[a-z0-9-]+$/),
              titleFrench: z.string().min(1),
              titleGerman: germanTextSchema,
              level: levelSourceSchema,
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type SeasonsSource = z.infer<typeof seasonsSourceSchema>;

const azureVoiceNameSchema = z.string().regex(/^fr-FR-[A-Za-z]+Neural$/, 'una voz neuronal estándar de Azure, p. ej. "fr-FR-DeniseNeural"');

export const charactersSourceSchema = z.array(
  z.strictObject({
    id: z.string().regex(/^[a-z]+$/),
    displayName: z.string().min(1),
    voiceName: azureVoiceNameSchema,
    /** Second verified voice to switch to after listening (only in the content config, never in the app). */
    alternativeVoiceName: azureVoiceNameSchema.optional(),
    /**
     * Own pitch («-8%», a signed percentage) so one voice can sound like another person (Noah = Eloise,
     * a little lower; chosen after listening on 20 Dec 2026). Part of the audio name only when set.
     */
    voicePitch: z
      .string()
      .regex(/^[+-]\d{1,2}%$/, 'voicePitch: un porcentaje con signo, por ejemplo "+12%"')
      .optional(),
  }),
);
export type CharacterSource = z.infer<typeof charactersSourceSchema>[number];

/** content/placement.yaml — «Wo stehst du?» (PRD v7 3.3). Ids are local to the file. */
const placementLevelField = { level: levelSourceSchema };
export const placementSourceSchema = z.strictObject({
  items: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({
          type: z.literal('hoeren'),
          id: localIdSchema,
          ...placementLevelField,
          instructionGerman: germanTextSchema,
          speaker: z.string().min(1),
          audioText: markedFrenchSchema,
          question: comprehensionQuestionSourceSchema,
        }),
        z.strictObject({ type: z.literal('lesen'), id: localIdSchema, ...placementLevelField, lesen: lesenSourceSchema }),
        z.strictObject({ type: z.literal('luecke'), id: localIdSchema, ...placementLevelField, gap: gapExerciseSourceSchema }),
        z.strictObject({
          type: z.literal('sprechen'),
          id: localIdSchema,
          ...placementLevelField,
          exercise: z.discriminatedUnion('type', [nachsprechenSourceSchema, freieAntwortSourceSchema]),
        }),
      ]),
    )
    .min(1, 'el test de nivel necesita ítems'),
});
export type PlacementSource = z.infer<typeof placementSourceSchema>;
