/**
 * Compiled content schema, shared by the content compiler (writes it) and the app (validates
 * downloaded JSON before activating it). The zod schemas are the single source of truth; the
 * TypeScript types are inferred from them.
 */
import { z } from 'zod';

/**
 * 2: seven-step lesson (PRD v6 4.1) with Hören zuerst, Kurz geübt, Lesen and Schreiben.
 * 3: seasons, episode level / warm-up / markup style (PRD v7). Published under content/v2/ so the
 *    APKs that only understand version 2 keep reading content/v1/.
 * 4: episode status draft/published (PRD v7.1 7.2) and the content types of episodes 3–6. Published
 *    under content/v3/; APKs 1.1.x keep reading content/v2/ (episodes 1–2).
 * 5: season 2 (episodes 7–12): new documents and writing forms, group chats, several epilogue
 *    documents, «Welcher Zug?» departure options, a speaker's own pitch. Published under content/v4/
 *    (APK 1.3.0); APKs 1.2.x keep reading content/v3/ (season 1). From 1.3.0 an unknown document type
 *    or writing form no longer blocks an update: it is shown as a notice / a plain message.
 */
export const CONTENT_SCHEMA_VERSION = 5;

/** CEFR level of an episode or a placement item (PRD v7 3.1): the course goes from A2+ to B1. */
export const cefrLevelSchema = z.enum(['A2', 'A2+', 'B1']);
export type CefrLevel = z.infer<typeof cefrLevelSchema>;

/**
 * PRD v7.1 7.2: a «draft» episode (script not yet reviewed by a native speaker) is playable only in
 * the development build; the release APK shows it as «Bald verfügbar». Drafts never get audio
 * generated for publication and are never published to R2.
 */
export const episodeStatusSchema = z.enum(['draft', 'published']);
export type EpisodeStatus = z.infer<typeof episodeStatusSchema>;

/**
 * PRD v7 6.3: "full" marks silent letters and gender everywhere; "light" (from episode 2) marks
 * them only on vocabulary cards and Nachsprechen sentences — dialogues carry only the liaisons.
 */
export const markupStyleSchema = z.enum(['full', 'light']);
export type MarkupStyle = z.infer<typeof markupStyleSchema>;

export const genderSchema = z.enum(['m', 'f']);
export type Gender = z.infer<typeof genderSchema>;

/** A piece of a word: "êt" + "es" (silent) for "êt[es]". */
export const textSegmentSchema = z.object({
  text: z.string().min(1),
  isSilent: z.boolean(),
});
export type TextSegment = z.infer<typeof textSegmentSchema>;

export const displayWordSchema = z.object({
  /** Punctuation or quotes shown before the word, e.g. "«". */
  leadingText: z.string(),
  segments: z.array(textSegmentSchema).min(1),
  /** Spaces and punctuation after the word, e.g. " ! ". */
  trailingText: z.string(),
  /** Draw the liaison arc under this word and the next one. */
  liaisonToNext: z.boolean(),
  /** Nominal group marked {m:…} or {f:…}: coloured, article always visible. */
  genderGroup: z.object({ gender: genderSchema, groupIndex: z.number().int().min(0) }).optional(),
  /** True for an elided article (l') at the start of a gender group: the app shows "(m.)" / "(f.)". */
  showsGenderLabel: z.boolean().optional(),
});
export type DisplayWord = z.infer<typeof displayWordSchema>;

export const markedSentenceSchema = z.object({
  /** Plain text without any markup: what TTS speaks and what Azure assesses against. */
  cleanText: z.string().min(1),
  words: z.array(displayWordSchema).min(1),
});
export type MarkedSentence = z.infer<typeof markedSentenceSchema>;

/** Relative paths inside the content root, e.g. "audio/3f9ac1….mp3". */
export const sentenceAudioSchema = z.object({
  normal: z.string().min(1),
  slow: z.string().min(1),
  /** Native speed (PRD v7 §3.3), played in Herausfordernd. */
  natural: z.string().min(1),
});
export type SentenceAudio = z.infer<typeof sentenceAudioSchema>;

/** PRD v7.1: a voice message or phone call (band-pass filter and a beep before and after). */
export const audioEffectSchema = z.enum(['phone']);
export type AudioEffect = z.infer<typeof audioEffectSchema>;

export const spokenSentenceSchema = z.object({
  sentence: markedSentenceSchema,
  speakerId: z.string().min(1),
  audio: sentenceAudioSchema,
  /** Read letter by letter («Hör und tipp!»: W, E, B, E, R). Absent = read normally. */
  spellOut: z.literal(true).optional(),
  audioEffect: audioEffectSchema.optional(),
});
export type SpokenSentence = z.infer<typeof spokenSentenceSchema>;

export const vocabularyCardSchema = z.object({
  id: z.string().min(1),
  term: spokenSentenceSchema,
  german: z.string().min(1),
  example: spokenSentenceSchema,
});
export type VocabularyCard = z.infer<typeof vocabularyCardSchema>;

export const dialogueLineSchema = z.object({
  id: z.string().min(1),
  spoken: spokenSentenceSchema,
  german: z.string().min(1),
});
export type DialogueLine = z.infer<typeof dialogueLineSchema>;

export const microExplanationSchema = z.object({
  titleGerman: z.string().min(1),
  /** «Meine Grammatik» groups explanations by situation («Bestellen»), never by grammar terms (PRD 4.11). */
  situationGerman: z.string().min(1),
  /** Light markdown: paragraphs, **bold**, *italic*. */
  bodyGerman: z.string().min(1),
});
export type MicroExplanation = z.infer<typeof microExplanationSchema>;

/** Azure score of one word of a reference audio (build-time calibration, PRD 4.5). */
export const referenceWordScoreSchema = z.object({ word: z.string().min(1), accuracyScore: z.number().min(0).max(100) });

export const nachsprechenExerciseSchema = z.object({
  type: z.literal('nachsprechen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  model: spokenSentenceSchema,
  german: z.string().optional(),
  /** Calibration (PRD 4.5): words the reference audio itself scored below 85 — never flagged. Filled by content:build. */
  referenceUnreliableWords: z.array(z.string()),
  /** Azure score of every word of the reference audio, in order (Omission = 0). Empty until content:build ran. */
  referenceWordScores: z.array(referenceWordScoreSchema),
});

export const katrinsSatzExerciseSchema = z.object({
  type: z.literal('katrinsSatz'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
  /** Model audio of the first accepted answer. */
  model: spokenSentenceSchema,
  /** Words that must appear (e.g. "parce que"); used offline and as a hint for the language model. */
  requiredWords: z.array(z.string().min(1)),
  /** True when any meaningful sentence with the required words is valid (judged by the language model online). */
  openEvaluation: z.boolean(),
  /**
   * "reference": judged like Nachsprechen against the model sentence (Azure pronunciation online, the
   * same sentence offline) — for spelling («Double V, E, B, E, R.»), whose single letters recognisers
   * transcribe unreliably. Absent = the transcript is compared with every accepted answer.
   */
  evaluation: z.literal('reference').optional(),
  /** Only with evaluation "reference": build-time calibration, as in Nachsprechen. */
  referenceUnreliableWords: z.array(z.string()).optional(),
  referenceWordScores: z.array(referenceWordScoreSchema).optional(),
});

export const freieAntwortExerciseSchema = z.object({
  type: z.literal('freieAntwort'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  question: spokenSentenceSchema,
  suggestedAnswer: spokenSentenceSchema,
  validExamples: z.array(z.string().min(1)),
  noteForModel: z.string().optional(),
});

export const speakingExerciseSchema = z.discriminatedUnion('type', [
  nachsprechenExerciseSchema,
  katrinsSatzExerciseSchema,
  freieAntwortExerciseSchema,
]);
export type SpeakingExercise = z.infer<typeof speakingExerciseSchema>;
export type NachsprechenExercise = z.infer<typeof nachsprechenExerciseSchema>;
export type KatrinsSatzExercise = z.infer<typeof katrinsSatzExerciseSchema>;
export type FreieAntwortExercise = z.infer<typeof freieAntwortExerciseSchema>;

const choiceItemSchema = z.object({
  options: z.array(z.string().min(1)).min(2),
  correctOptionIndex: z.number().int().min(0),
});

export const satzBauenGameSchema = z.object({
  type: z.literal('satzBauen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  blocks: z.array(z.string().min(1)).min(2),
  solution: spokenSentenceSchema,
});

export const multipleChoiceGameSchema = z.object({
  type: z.literal('multipleChoice'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  items: z.array(choiceItemSchema.extend({ prompt: markedSentenceSchema })).min(1),
});

export const zuordnenGameSchema = z.object({
  type: z.literal('zuordnen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  pairs: z.array(z.object({ left: z.string().min(1), right: z.string().min(1) })).min(2),
});

/** How the options of «Hören und wählen» look: trainDeparture = rows of a departure board («Welcher Zug?», Ep. 9). */
export const choiceOptionStyleSchema = z.enum(['trainDeparture']);
export type ChoiceOptionStyle = z.infer<typeof choiceOptionStyleSchema>;

export const hoerenUndWaehlenGameSchema = z.object({
  type: z.literal('hoerenUndWaehlen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  items: z.array(choiceItemSchema.extend({ spoken: spokenSentenceSchema })).min(1),
  /** Absent = normal option buttons. An unknown style (newer content) falls back to normal buttons. */
  optionStyle: choiceOptionStyleSchema.optional().catch(undefined),
});

/** Sort every item into one of the categories (e.g. «il faut» / «il ne faut pas»); categories stay available. */
export const kategorisierenGameSchema = z.object({
  type: z.literal('kategorisieren'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  categories: z.array(z.string().min(1)).min(2),
  items: z.array(z.object({ text: z.string().min(1), categoryIndex: z.number().int().min(0) })).min(2),
});

/** Put the sentences in the right order (Katrin's day, the plan of the visit). */
export const reihenfolgeGameSchema = z.object({
  type: z.literal('reihenfolge'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  sentencesInOrder: z.array(z.string().min(1)).min(3),
});

/**
 * «Hör und tipp!»: a word is spelled out (spoken.spellOut) and she types it; case and accents do not
 * count. Phone numbers are dictated in pairs and only the digits count.
 */
export const hoerUndTippItemSchema = z.object({
  answerKind: z.enum(['spelling', 'phoneNumber']),
  answer: z.string().min(1),
  spoken: spokenSentenceSchema,
  /** Shown only in «Herausfordernd» (PRD v7 §3.3). */
  challengeOnly: z.boolean().optional(),
});
export type HoerUndTippItem = z.infer<typeof hoerUndTippItemSchema>;
export const hoerUndTippGameSchema = z.object({
  type: z.literal('hoerUndTipp'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  items: z.array(hoerUndTippItemSchema).min(1),
});

export const miniGameSchema = z.discriminatedUnion('type', [
  satzBauenGameSchema,
  multipleChoiceGameSchema,
  zuordnenGameSchema,
  hoerenUndWaehlenGameSchema,
  kategorisierenGameSchema,
  reihenfolgeGameSchema,
  hoerUndTippGameSchema,
]);
export type MiniGame = z.infer<typeof miniGameSchema>;

/** "Das kann ich schon": a mini-game or a short free speaking item (e.g. "Je m'appelle …"). */
export const sprechenChallengeItemSchema = z.object({
  type: z.literal('sprechen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  suggestedAnswer: spokenSentenceSchema,
  requiredWords: z.array(z.string().min(1)),
});
export const challengeItemSchema = z.discriminatedUnion('type', [
  satzBauenGameSchema,
  multipleChoiceGameSchema,
  zuordnenGameSchema,
  hoerenUndWaehlenGameSchema,
  kategorisierenGameSchema,
  reihenfolgeGameSchema,
  hoerUndTippGameSchema,
  sprechenChallengeItemSchema,
]);
export type ChallengeItem = z.infer<typeof challengeItemSchema>;

/**
 * A question with options (Hören zuerst, Lesen). The source lists the correct answer first; the
 * app shuffles the options before showing them.
 */
export const comprehensionQuestionSchema = z.object({
  id: z.string().min(1),
  questionGerman: z.string().min(1),
  options: z.array(z.string().min(1)).min(2),
  correctOptionIndex: z.number().int().min(0),
  /** Extra question shown only in «Herausfordernd» (PRD v7 §3.3). */
  challengeOnly: z.boolean().optional(),
});
export type ComprehensionQuestion = z.infer<typeof comprehensionQuestionSchema>;

/** Hören zuerst (PRD 4.8): the whole dialogue without text, then 1–2 questions in German. */
export const hoerenZuerstSchema = z.object({
  instructionGerman: z.string().min(1),
  questions: z.array(comprehensionQuestionSchema).min(1),
});
export type HoerenZuerst = z.infer<typeof hoerenZuerstSchema>;

/** The gap in a Kurz geübt sentence, e.g. "Vous ___ de Lyon ?". */
export const GAP_MARKER = '___';

/** Kurz geübt (PRD 4.1 step 4): a sentence with a gap and options; also a grammar review item. */
export const gapExerciseSchema = z.object({
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  sentenceWithGap: z.string().includes(GAP_MARKER),
  options: z.array(z.string().min(1)).min(2),
  correctOptionIndex: z.number().int().min(0),
  /** The complete sentence, with audio: played after answering. */
  solution: spokenSentenceSchema,
});
export type GapExercise = z.infer<typeof gapExerciseSchema>;

/**
 * How the document looks. message = SMS bubble. Episodes 3–6 add a departure board, a medicine
 * package, the doctor's advice sheet, a menu, a receipt (monospaced, figures aligned), an event
 * programme and an e-mail. Season 2 adds a recipe, a weather forecast, a tourist information panel,
 * a handwritten card (postcard, invitation), a newspaper clipping, a price table and an «état des
 * lieux» report (both monospaced, columns aligned) and a group chat (every message with its sender).
 */
export const readingDocumentTypeSchema = z.enum([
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
]);
export type ReadingDocumentType = z.infer<typeof readingDocumentTypeSchema>;

/** A piece of a document line; glossaryId marks a word the learner can tap. */
export const documentSegmentSchema = z.object({ text: z.string().min(1), glossaryId: z.string().min(1).optional() });
export type DocumentSegment = z.infer<typeof documentSegmentSchema>;

export const glossaryEntrySchema = z.object({ id: z.string().min(1), french: spokenSentenceSchema, german: z.string().min(1) });
export type GlossaryEntry = z.infer<typeof glossaryEntrySchema>;

/** A group chat (documentType "groupChat"): «Groupe « Surprise pour Katrin » — 9 membres». */
export const groupChatSchema = z.object({
  groupName: z.string().min(1),
  memberCount: z.number().int().min(2),
  messages: z.array(z.object({ senderName: z.string().min(1), lines: z.array(z.array(documentSegmentSchema)).min(1) })).min(1),
});
export type GroupChat = z.infer<typeof groupChatSchema>;

/** A short real document with tappable words (Lesen, and the epilogue of a season). */
export const readingDocumentSchema = z.object({
  titleGerman: z.string().min(1),
  introGerman: z.string().min(1),
  /** A type this app does not know yet (newer content) is shown as a notice instead of blocking the update. */
  documentType: readingDocumentTypeSchema.catch('notice'),
  /** Who sent it (documentType "message" and "email"). */
  senderName: z.string().min(1).optional(),
  /** Subject line of an e-mail. */
  subject: z.string().min(1).optional(),
  /** One entry per line; an empty array is an empty line. A group chat also lists every message here,
   * its first line starting with «Sender : », so a reader that does not know group chats still shows it. */
  documentLines: z.array(z.array(documentSegmentSchema)),
  glossary: z.array(glossaryEntrySchema),
  /** documentType "groupChat": the group header and every message with its sender. */
  groupChat: groupChatSchema.optional(),
});
export type ReadingDocument = z.infer<typeof readingDocumentSchema>;

/** Lesen (PRD 4.9): a short real document, tappable words with audio and translation, questions. */
export const lesenSchema = readingDocumentSchema.extend({
  questions: z.array(comprehensionQuestionSchema).min(1),
  /** Short note in German under the document (e.g. «le syndic»). */
  noteGerman: z.string().min(1).optional(),
  /** «Gut zu wissen»: a cultural note shown as its own card after the questions (PRD v7.1). */
  culturalNoteGerman: z.string().min(1).optional(),
});
export type Lesen = z.infer<typeof lesenSchema>;

/**
 * Where she writes. Absent = a message (SMS). webForm: fixed fields and one free field; review:
 * stars, a title and the text; formalEmail: subject and body. The title or subject she types is
 * sent to the check together with the text («Titre : …» / «Objet : …»). Season 2: groupChat (a
 * message to a chat group), card (greeting card or postcard), diary (a page of her diary) and speech
 * (a short speech; readAloud offers «Lies deine Rede vor!» after the check).
 */
export const writingFormSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('webForm'),
    formTitle: z.string().min(1),
    fixedFields: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })),
    textFieldLabel: z.string().min(1),
  }),
  z.object({
    kind: z.literal('review'),
    formTitle: z.string().min(1),
    starCount: z.number().int().min(1).max(5),
    titleFieldLabel: z.string().min(1),
    textFieldLabel: z.string().min(1),
  }),
  z.object({
    kind: z.literal('formalEmail'),
    recipientName: z.string().min(1),
    subjectFieldLabel: z.string().min(1),
  }),
  z.object({
    kind: z.literal('groupChat'),
    groupName: z.string().min(1),
    memberCount: z.number().int().min(2),
  }),
  z.object({
    kind: z.literal('card'),
    cardStyle: z.enum(['greetingCard', 'postcard']),
  }),
  z.object({
    kind: z.literal('diary'),
  }),
  z.object({
    kind: z.literal('speech'),
    /** «Lies deine Rede vor!»: after the written check she may read her own text aloud (/assess-open). */
    readAloud: z.boolean(),
  }),
]);
export type WritingForm = z.infer<typeof writingFormSchema>;

/** Schreiben (PRD 4.10): 1–3 sentences the learner would really write. */
export const schreibenSchema = z.object({
  id: z.string().min(1),
  titleGerman: z.string().min(1),
  introGerman: z.string().min(1).optional(),
  /** A form this app does not know yet (newer content) becomes a plain message instead of blocking the update. */
  form: writingFormSchema.optional().catch(undefined),
  /** Short tip in German above the text field (e.g. «Mit tu sagst du toi statt vous»). */
  tipGerman: z.string().min(1).optional(),
  /** The message she answers (e.g. Claire's SMS), with audio. */
  receivedMessage: z.object({ senderName: z.string().min(1), spoken: spokenSentenceSchema }).optional(),
  taskGerman: z.string().min(1),
  /** Shown offline to compare, and sent to the language model as reference. */
  modelAnswers: z.array(z.string().min(1)).min(1),
  /** Optional word blocks that insert themselves into the text. */
  helpBlocks: z.array(z.string().min(1)),
  noteForModel: z.string().min(1).optional(),
  /**
   * What the language model must check besides grammar, e.g. «Formal register: vous, Monsieur,
   * Cordialement; no Salut, no Bisous». A missing formal greeting or closing is then the only correction.
   */
  writingCriteria: z.string().min(1).optional(),
});
export type Schreiben = z.infer<typeof schreibenSchema>;

/** Spaced-repetition item (PRD 5.1, 4.11): words, expressions, whole sentences and Kurz geübt gaps. */
export const reviewItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['vocabulary', 'sentence', 'grammar']),
  french: spokenSentenceSchema,
  /** German meaning or prompt; absent when the source has no German text. */
  german: z.string().optional(),
  /** True when german is an instruction ("Sag, dass …") rather than the meaning: the item is then only
   * used for exercises that start from German, never as an answer option. Absent in older content. */
  germanIsInstruction: z.boolean().optional(),
  /** Other French answers that count as correct (Katrins Satz). */
  alternativeAnswers: z.array(z.string()),
  /** Grammar items: the Kurz geübt gap (french is the complete sentence). */
  gap: z.object({ sentenceWithGap: z.string().includes(GAP_MARKER), options: z.array(z.string().min(1)).min(2), correctOptionIndex: z.number().int().min(0) }).optional(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export const lessonSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  id: z.string().min(1),
  episodeId: z.string().min(1),
  order: z.number().int().min(1),
  titleGerman: z.string().min(1),
  goalGerman: z.string().min(1),
  skippableWithChallenge: z.boolean(),
  /** imagePath (e.g. "images/ep01-l1-scene.png") is set by content:build: placeholder or final illustration. */
  scene: z.object({ illustration: z.string().min(1), description: z.string().min(1), imagePath: z.string().min(1).optional() }),
  hoerenZuerst: hoerenZuerstSchema.optional(),
  vocabulary: z.array(vocabularyCardSchema),
  /** «Mein Wortschatz» groups the words by situation («Bäckerei», «Nachbarn»). */
  vocabularySituationGerman: z.string().min(1),
  dialogue: z.array(dialogueLineSchema),
  microExplanation: microExplanationSchema,
  kurzGeuebt: z.array(gapExerciseSchema),
  speaking: z.array(speakingExerciseSchema).min(1),
  /** Exactly one of lesen / schreiben (alternating by lesson). */
  lesen: lesenSchema.optional(),
  schreiben: schreibenSchema.optional(),
  miniGame: miniGameSchema,
  canDoChallenge: z.array(challengeItemSchema),
  reviewItems: z.array(reviewItemSchema),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const characterSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  voiceName: z.string().regex(/^fr-FR-[A-Za-z]+Neural$/),
  /** Own pitch on a voice («-8%»): Noah (6) speaks with Eloise, a little lower than the plain voice. */
  voicePitch: z.string().regex(/^[+-]\d{1,2}%$/).optional(),
});
export type Character = z.infer<typeof characterSchema>;

export const episodeSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  id: z.string().min(1),
  order: z.number().int().min(1),
  titleFrench: z.string().min(1),
  titleGerman: z.string().min(1),
  seasonId: z.string().min(1),
  level: cefrLevelSchema,
  status: episodeStatusSchema,
  /** Episode 1 (PRD v7 3.3): optional «Aufwärmen», can be marked as done with one short challenge. */
  isWarmUp: z.boolean(),
  markupStyle: markupStyleSchema,
  lessonIds: z.array(z.string().min(1)).min(1),
  closingCanDoGerman: z.string().min(1),
  /** Teaser on the closing screen («Nächste Episode: …»). */
  nextEpisodeTeaserGerman: z.string().min(1).optional(),
  aiPractice: z.object({ promptGerman: z.string().min(1), tipGerman: z.string().min(1) }),
  /** Last episode of a season: a document she reads after the closing (no questions). */
  epilogue: readingDocumentSchema.optional(),
  /** More epilogue documents shown after the first one (Episode 12: Garnier's message, then Claire's). */
  additionalEpilogueDocuments: z.array(readingDocumentSchema).optional(),
  /** Last episode of a season: the season-end screen («Staffel 1 geschafft! …»). */
  seasonFinaleGerman: z.string().min(1).optional(),
  characters: z.array(characterSchema),
});
export type Episode = z.infer<typeof episodeSchema>;

/** An episode of a season: published (its files are in the manifest) or announced («Bald verfügbar»). */
export const seasonEpisodeSchema = z.object({
  order: z.number().int().min(1),
  episodeId: z.string().min(1),
  titleFrench: z.string().min(1),
  titleGerman: z.string().min(1),
  level: cefrLevelSchema,
  isPublished: z.boolean(),
});
export type SeasonEpisode = z.infer<typeof seasonEpisodeSchema>;

/** PRD v7 3.1: two seasons of six episodes, each a continuous story of Katrin in Lyon. */
export const seasonSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  titleGerman: z.string().min(1),
  episodes: z.array(seasonEpisodeSchema).min(1),
});
export type Season = z.infer<typeof seasonSchema>;

/**
 * «Wo stehst du?» (PRD v7 3.3): about 5 minutes, optional and without a mark. Listening, reading, one
 * grammar gap per level and two spoken sentences; each item belongs to one level (A2, A2+, B1).
 */
const placementItemBaseShape = { id: z.string().min(1), level: cefrLevelSchema };
export const placementItemSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hoeren'), ...placementItemBaseShape, instructionGerman: z.string().min(1), spoken: spokenSentenceSchema, question: comprehensionQuestionSchema }),
  z.object({ type: z.literal('lesen'), ...placementItemBaseShape, lesen: lesenSchema }),
  z.object({ type: z.literal('luecke'), ...placementItemBaseShape, gap: gapExerciseSchema }),
  z.object({
    type: z.literal('sprechen'),
    ...placementItemBaseShape,
    exercise: z.discriminatedUnion('type', [nachsprechenExerciseSchema, freieAntwortExerciseSchema]),
  }),
]);
export type PlacementItem = z.infer<typeof placementItemSchema>;

export const placementTestSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  /** Voices and names of the speakers in the test. */
  characters: z.array(characterSchema),
  items: z.array(placementItemSchema).min(1),
});
export type PlacementTest = z.infer<typeof placementTestSchema>;

/** Every content file the app downloads, with its integrity hash. */
export const manifestAssetSchema = z.object({
  path: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().min(0),
});
export type ManifestAsset = z.infer<typeof manifestAssetSchema>;

/** What one app version brings, in German and for the learner (content/release.json). */
export const releaseNoteSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  changes: z.array(z.string().trim().min(1)).min(1),
});
export type ReleaseNote = z.infer<typeof releaseNoteSchema>;

export const contentManifestSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  contentVersion: z.string().min(1),
  generatedAt: z.string().min(1),
  latestAppVersion: z.string().min(1),
  minAppVersion: z.string().min(1),
  apkDownloadUrl: z.string(),
  /** Absent in manifests from before app 1.5.1; older apps ignore it. */
  releaseNotes: z.array(releaseNoteSchema).optional(),
  seasons: z.array(seasonSchema).min(1),
  episodes: z.array(z.object({ id: z.string().min(1), file: z.string().min(1), lessonFiles: z.array(z.string().min(1)) })),
  /** The level test (PRD v7); absent = the app does not offer it. */
  placementFile: z.string().min(1).optional(),
  assets: z.array(manifestAssetSchema),
  /**
   * Set only on the local draft manifest (content/build/drafts, served to the development build by
   * `npm run content:serve-drafts`). content:publish refuses any manifest that carries it.
   */
  isDraftPreview: z.literal(true).optional(),
});
export type ContentManifest = z.infer<typeof contentManifestSchema>;

/**
 * Text for the voice and the speech check: the same text without emoji. An emoji is only shown on
 * screen (Episode 12: «À bientôt, ma reine ! 👑»); it is never read by the TTS nor sent to an evaluation.
 */
export function withoutEmoji(text: string): string {
  const emojiPattern = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}\u{20E3}]/gu;
  // Text without emoji stays exactly as it is (its audio file name is a hash of it).
  if (!text.match(emojiPattern)) return text;
  return text
    .replace(emojiPattern, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
