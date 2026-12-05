/**
 * Compiled content schema, shared by the content compiler (writes it) and the app (validates
 * downloaded JSON before activating it). The zod schemas are the single source of truth; the
 * TypeScript types are inferred from them.
 */
import { z } from 'zod';

/** 2: seven-step lesson (PRD v6 4.1) with Hören zuerst, Kurz geübt, Lesen and Schreiben. */
export const CONTENT_SCHEMA_VERSION = 2;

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
});
export type SentenceAudio = z.infer<typeof sentenceAudioSchema>;

export const spokenSentenceSchema = z.object({
  sentence: markedSentenceSchema,
  speakerId: z.string().min(1),
  audio: sentenceAudioSchema,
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

export const nachsprechenExerciseSchema = z.object({
  type: z.literal('nachsprechen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  model: spokenSentenceSchema,
  german: z.string().optional(),
  /** Calibration (PRD 4.5): words the reference audio itself scored below 85 — never flagged. Filled by content:build. */
  referenceUnreliableWords: z.array(z.string()),
  /** Azure score of every word of the reference audio, in order (Omission = 0). Empty until content:build ran. */
  referenceWordScores: z.array(z.object({ word: z.string().min(1), accuracyScore: z.number().min(0).max(100) })),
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

export const hoerenUndWaehlenGameSchema = z.object({
  type: z.literal('hoerenUndWaehlen'),
  id: z.string().min(1),
  instructionGerman: z.string().min(1),
  items: z.array(choiceItemSchema.extend({ spoken: spokenSentenceSchema })).min(1),
});

export const miniGameSchema = z.discriminatedUnion('type', [
  satzBauenGameSchema,
  multipleChoiceGameSchema,
  zuordnenGameSchema,
  hoerenUndWaehlenGameSchema,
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

export const readingDocumentTypeSchema = z.enum(['notice', 'chalkboard', 'message']);
export type ReadingDocumentType = z.infer<typeof readingDocumentTypeSchema>;

/** A piece of a document line; glossaryId marks a word the learner can tap. */
export const documentSegmentSchema = z.object({ text: z.string().min(1), glossaryId: z.string().min(1).optional() });
export type DocumentSegment = z.infer<typeof documentSegmentSchema>;

export const glossaryEntrySchema = z.object({ id: z.string().min(1), french: spokenSentenceSchema, german: z.string().min(1) });
export type GlossaryEntry = z.infer<typeof glossaryEntrySchema>;

/** Lesen (PRD 4.9): a short real document, tappable words with audio and translation, questions. */
export const lesenSchema = z.object({
  titleGerman: z.string().min(1),
  introGerman: z.string().min(1),
  documentType: readingDocumentTypeSchema,
  /** Who sent the message (documentType "message"). */
  senderName: z.string().min(1).optional(),
  /** One entry per line; an empty array is an empty line. */
  documentLines: z.array(z.array(documentSegmentSchema)),
  glossary: z.array(glossaryEntrySchema),
  questions: z.array(comprehensionQuestionSchema).min(1),
  /** Short cultural note in German (e.g. «le syndic»). */
  noteGerman: z.string().min(1).optional(),
});
export type Lesen = z.infer<typeof lesenSchema>;

/** Schreiben (PRD 4.10): 1–3 sentences the learner would really write. */
export const schreibenSchema = z.object({
  id: z.string().min(1),
  titleGerman: z.string().min(1),
  introGerman: z.string().min(1).optional(),
  /** The message she answers (e.g. Claire's SMS), with audio. */
  receivedMessage: z.object({ senderName: z.string().min(1), spoken: spokenSentenceSchema }).optional(),
  taskGerman: z.string().min(1),
  /** Shown offline to compare, and sent to the language model as reference. */
  modelAnswers: z.array(z.string().min(1)).min(1),
  /** Optional word blocks that insert themselves into the text. */
  helpBlocks: z.array(z.string().min(1)),
  noteForModel: z.string().min(1).optional(),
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
});
export type Character = z.infer<typeof characterSchema>;

export const episodeSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  id: z.string().min(1),
  order: z.number().int().min(1),
  titleFrench: z.string().min(1),
  titleGerman: z.string().min(1),
  lessonIds: z.array(z.string().min(1)).min(1),
  closingCanDoGerman: z.string().min(1),
  aiPractice: z.object({ promptGerman: z.string().min(1), tipGerman: z.string().min(1) }),
  characters: z.array(characterSchema),
});
export type Episode = z.infer<typeof episodeSchema>;

/** Every content file the app downloads, with its integrity hash. */
export const manifestAssetSchema = z.object({
  path: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().min(0),
});
export type ManifestAsset = z.infer<typeof manifestAssetSchema>;

export const contentManifestSchema = z.object({
  schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
  contentVersion: z.string().min(1),
  generatedAt: z.string().min(1),
  latestAppVersion: z.string().min(1),
  minAppVersion: z.string().min(1),
  apkDownloadUrl: z.string(),
  episodes: z.array(z.object({ id: z.string().min(1), file: z.string().min(1), lessonFiles: z.array(z.string().min(1)) })),
  assets: z.array(manifestAssetSchema),
});
export type ContentManifest = z.infer<typeof contentManifestSchema>;
