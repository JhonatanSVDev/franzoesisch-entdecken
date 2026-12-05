/**
 * Compiles one lesson source file (YAML + script markup) into the JSON the app reads.
 * All problems are collected (not just the first) and reported with file:line:column.
 */
import {
  CONTENT_SCHEMA_VERSION,
  GAP_MARKER,
  lessonSchema,
  type ChallengeItem,
  type Character,
  type ComprehensionQuestion,
  type DialogueLine,
  type DocumentSegment,
  type GapExercise,
  type GlossaryEntry,
  type HoerenZuerst,
  type Lesen,
  type Lesson,
  type Schreiben,
  type MarkedSentence,
  type MiniGame,
  type ReviewItem,
  type SpeakingExercise,
  type SpokenSentence,
  type VocabularyCard,
} from '@franzoesisch/content-schema';
import type { z } from 'zod';
import { sentenceAudioFor } from './audioNaming';
import type { ContentDiagnostic } from './diagnostics';
import { MarkupError, parseMarkup } from './markup/parseMarkup';
import { lessonSourceSchema, type ChallengeItemSource, type LesenSource, type LessonSource, type MiniGameSource } from './sourceSchema';
import { YamlSource, type SourcePath } from './yamlSource';

export const NARRATOR_CHARACTER_ID = 'narrator';
const DIALOGUE_LINE_PATTERN = /^@([a-z]+):\s*(.+)$/s;

export interface LessonCompileContext {
  filePath: string;
  episodeId: string;
  charactersById: ReadonlyMap<string, Character>;
}

export interface LessonCompileResult {
  lesson: Lesson | null;
  diagnostics: ContentDiagnostic[];
  /** Do not stop the build: missing recommended steps (PRD 4.1). */
  warnings: ContentDiagnostic[];
}

/** PRD 4.1: at least three speaking moments and two quick grammar items per lesson. */
const RECOMMENDED_SPEAKING_COUNT = 3;
const RECOMMENDED_GAP_EXERCISE_COUNT = 2;

const LETTER = String.raw`\p{L}`;

/**
 * Splits a document line into plain text and tappable glossary words. Terms are matched
 * case-insensitively as whole words; longer terms win where they overlap ("en panne" before "panne").
 */
export function segmentDocumentLine(lineText: string, glossaryTerms: readonly { id: string; french: string }[]): DocumentSegment[] {
  const glossaryIdByPosition: (string | undefined)[] = new Array<string | undefined>(lineText.length).fill(undefined);
  const termsLongestFirst = [...glossaryTerms].sort((first, second) => second.french.length - first.french.length);
  for (const glossaryTerm of termsLongestFirst) {
    const escapedTerm = glossaryTerm.french.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const termPattern = new RegExp(`(?<!${LETTER})${escapedTerm}(?!${LETTER})`, 'giu');
    for (const termMatch of lineText.matchAll(termPattern)) {
      const matchStart = termMatch.index;
      const matchEnd = matchStart + termMatch[0].length;
      if (glossaryIdByPosition.slice(matchStart, matchEnd).some((takenId) => takenId !== undefined)) continue;
      glossaryIdByPosition.fill(glossaryTerm.id, matchStart, matchEnd);
    }
  }
  const segments: DocumentSegment[] = [];
  let segmentStart = 0;
  for (let position = 1; position <= lineText.length; position += 1) {
    if (position < lineText.length && glossaryIdByPosition[position] === glossaryIdByPosition[segmentStart]) continue;
    const glossaryId = glossaryIdByPosition[segmentStart];
    segments.push({ text: lineText.slice(segmentStart, position), ...(glossaryId ? { glossaryId } : {}) });
    segmentStart = position;
  }
  return segments;
}

/** The document as lines without the empty lines around it (inner empty lines stay: they are layout). */
function documentLinesOf(documentText: string): string[] {
  const lines = documentText.split(/\r?\n/).map((lineText) => lineText.trimEnd());
  while (lines.length > 0 && lines[0] === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function reportZodIssues(yamlSource: YamlSource, zodError: z.ZodError): void {
  for (const zodIssue of zodError.issues) {
    const issuePath = zodIssue.path.filter((pathPart): pathPart is string | number => typeof pathPart !== 'symbol');
    const fieldName = issuePath.length > 0 ? `"${issuePath.join('.')}": ` : '';
    yamlSource.report(issuePath, `${fieldName}${zodIssue.message}`);
  }
}

/** Lowercase, unified apostrophes, single spaces: for required-word checks. */
export function normalizeForWordCheck(text: string): string {
  return text.toLowerCase().replace(/[’`]/g, "'").replace(/[.,!?;:…«»"]/g, ' ').replace(/\s+/g, ' ').trim();
}

function splitIntoSolutionTokens(text: string): string[] {
  return text.split(/\s+/).filter(Boolean).sort();
}

class LessonCompiler {
  private readonly lessonId: string;
  private readonly usedLocalIds = new Map<string, SourcePath>();

  constructor(
    private readonly yamlSource: YamlSource,
    private readonly lessonSource: LessonSource,
    private readonly context: LessonCompileContext,
  ) {
    this.lessonId = lessonSource.id;
  }

  private globalId(localId: string, path: SourcePath): string {
    if (this.usedLocalIds.has(localId)) this.yamlSource.report(path, `id "${localId}" repetido en esta lección`);
    this.usedLocalIds.set(localId, path);
    return `${this.lessonId}/${localId}`;
  }

  private marked(path: SourcePath, markedText: string): MarkedSentence | null {
    try {
      return parseMarkup(markedText);
    } catch (thrownError) {
      if (thrownError instanceof MarkupError) {
        this.yamlSource.report(path, thrownError.message, thrownError.columnInText);
        return null;
      }
      throw thrownError;
    }
  }

  private voiceOf(speakerId: string, path: SourcePath): string | null {
    const character = this.context.charactersById.get(speakerId);
    if (!character) {
      this.yamlSource.report(path, `personaje desconocido "${speakerId}" (no está en characters.json)`);
      return null;
    }
    return character.voiceName;
  }

  private spoken(path: SourcePath, markedText: string, speakerId: string, speakerPath: SourcePath = path): SpokenSentence | null {
    const sentence = this.marked(path, markedText);
    const voiceName = this.voiceOf(speakerId, speakerPath);
    if (!sentence || !voiceName) return null;
    return { sentence, speakerId, audio: sentenceAudioFor(sentence.cleanText, voiceName) };
  }

  private checkChoice(path: SourcePath, options: readonly string[], correctOption: number): void {
    if (correctOption >= options.length) {
      this.yamlSource.report([...path, 'correctOption'], `correctOption ${correctOption} no existe: hay ${options.length} opciones (se cuenta desde 0)`);
    }
    if (new Set(options).size !== options.length) this.yamlSource.report([...path, 'options'], 'hay opciones repetidas');
  }

  private checkRequiredWords(path: SourcePath, requiredWords: readonly string[], answers: readonly string[]): void {
    const normalizedAnswers = answers.map(normalizeForWordCheck);
    requiredWords.forEach((requiredWord, wordIndex) => {
      const normalizedRequiredWord = normalizeForWordCheck(requiredWord);
      if (!normalizedAnswers.some((normalizedAnswer) => ` ${normalizedAnswer} `.includes(` ${normalizedRequiredWord} `))) {
        this.yamlSource.report([...path, wordIndex], `"${requiredWord}" no aparece en ninguna de las respuestas de ejemplo`);
      }
    });
  }

  private compileGame(game: MiniGameSource | ChallengeItemSource, path: SourcePath): MiniGame | ChallengeItem | null {
    const id = this.globalId(game.id, [...path, 'id']);
    switch (game.type) {
      case 'satzBauen': {
        const solution = this.spoken([...path, 'solution'], game.solution, NARRATOR_CHARACTER_ID);
        if (!solution) return null;
        const blockTokens = splitIntoSolutionTokens(game.blocks.join(' '));
        const solutionTokens = splitIntoSolutionTokens(solution.sentence.cleanText);
        if (blockTokens.join('|') !== solutionTokens.join('|')) {
          this.yamlSource.report(
            [...path, 'blocks'],
            `con estos bloques no se puede formar la solución «${solution.sentence.cleanText}» (bloques: ${game.blocks.join(' · ')})`,
          );
        }
        return { type: 'satzBauen', id, instructionGerman: game.instructionGerman, blocks: game.blocks, solution };
      }
      case 'multipleChoice': {
        const items = game.items.map((item, itemIndex) => {
          const itemPath = [...path, 'items', itemIndex];
          this.checkChoice(itemPath, item.options, item.correctOption);
          const prompt = this.marked([...itemPath, 'prompt'], item.prompt);
          return prompt ? { prompt, options: item.options, correctOptionIndex: item.correctOption } : null;
        });
        if (items.some((item) => item === null)) return null;
        return { type: 'multipleChoice', id, instructionGerman: game.instructionGerman, items: items.filter((item) => item !== null) };
      }
      case 'zuordnen': {
        const leftSides = game.pairs.map((pair) => pair.left);
        const rightSides = game.pairs.map((pair) => pair.right);
        if (new Set(leftSides).size !== leftSides.length || new Set(rightSides).size !== rightSides.length) {
          this.yamlSource.report([...path, 'pairs'], 'zuordnen: cada lado de las parejas debe ser único');
        }
        return { type: 'zuordnen', id, instructionGerman: game.instructionGerman, pairs: game.pairs };
      }
      case 'hoerenUndWaehlen': {
        const speakerId = game.speaker ?? NARRATOR_CHARACTER_ID;
        const items = game.items.map((item, itemIndex) => {
          const itemPath = [...path, 'items', itemIndex];
          this.checkChoice(itemPath, item.options, item.correctOption);
          const spoken = this.spoken([...itemPath, 'audioText'], item.audioText, speakerId, [...path, 'speaker']);
          return spoken ? { spoken, options: item.options, correctOptionIndex: item.correctOption } : null;
        });
        if (items.some((item) => item === null)) return null;
        return { type: 'hoerenUndWaehlen', id, instructionGerman: game.instructionGerman, items: items.filter((item) => item !== null) };
      }
      case 'sprechen': {
        const suggestedAnswer = this.spoken([...path, 'suggestedAnswer'], game.suggestedAnswer, 'katrin');
        if (!suggestedAnswer) return null;
        this.checkRequiredWords([...path, 'requiredWords'], game.requiredWords, [suggestedAnswer.sentence.cleanText]);
        return { type: 'sprechen', id, instructionGerman: game.instructionGerman, suggestedAnswer, requiredWords: game.requiredWords };
      }
    }
  }

  private compileSpeaking(exercise: LessonSource['speaking'][number], path: SourcePath): SpeakingExercise | null {
    const id = this.globalId(exercise.id, [...path, 'id']);
    switch (exercise.type) {
      case 'nachsprechen': {
        const model = this.spoken([...path, 'sentence'], exercise.sentence, exercise.speaker, [...path, 'speaker']);
        if (!model) return null;
        return {
          type: 'nachsprechen',
          id,
          instructionGerman: exercise.instructionGerman,
          model,
          ...(exercise.german ? { german: exercise.german } : {}),
          referenceUnreliableWords: [],
          referenceWordScores: [],
        };
      }
      case 'katrinsSatz': {
        const acceptedAnswers = exercise.acceptedAnswers.map((answer, answerIndex) => this.marked([...path, 'acceptedAnswers', answerIndex], answer)?.cleanText ?? null);
        const firstAnswer = exercise.acceptedAnswers[0] as string;
        const model = this.spoken([...path, 'acceptedAnswers', 0], firstAnswer, 'katrin');
        if (exercise.openEvaluation && exercise.requiredWords.length === 0) {
          this.yamlSource.report([...path, 'openEvaluation'], 'openEvaluation necesita "requiredWords" (p. ej. ["parce que"]) para poder evaluar sin conexión');
        }
        const cleanAnswers = acceptedAnswers.filter((answer): answer is string => answer !== null);
        this.checkRequiredWords([...path, 'requiredWords'], exercise.requiredWords, cleanAnswers);
        if (!model || cleanAnswers.length !== acceptedAnswers.length) return null;
        return {
          type: 'katrinsSatz',
          id,
          instructionGerman: exercise.instructionGerman,
          acceptedAnswers: cleanAnswers,
          model,
          requiredWords: exercise.requiredWords,
          openEvaluation: exercise.openEvaluation,
        };
      }
      case 'freieAntwort': {
        const question = this.spoken([...path, 'question'], exercise.question, exercise.speaker, [...path, 'speaker']);
        const suggestedAnswer = this.spoken([...path, 'suggestedAnswer'], exercise.suggestedAnswer, 'katrin');
        const validExamples = exercise.validExamples.map((example, exampleIndex) => this.marked([...path, 'validExamples', exampleIndex], example)?.cleanText ?? null);
        if (!question || !suggestedAnswer || validExamples.some((example) => example === null)) return null;
        return {
          type: 'freieAntwort',
          id,
          instructionGerman: exercise.instructionGerman,
          question,
          suggestedAnswer,
          validExamples: validExamples.filter((example): example is string => example !== null),
          ...(exercise.noteForModel ? { noteForModel: exercise.noteForModel } : {}),
        };
      }
    }
  }

  private compileQuestions(questions: readonly { id: string; questionGerman: string; options: string[] }[], path: SourcePath): ComprehensionQuestion[] {
    return questions.map((question, questionIndex) => {
      const questionPath = [...path, questionIndex];
      this.checkChoice(questionPath, question.options, 0);
      return { id: this.globalId(question.id, [...questionPath, 'id']), questionGerman: question.questionGerman, options: question.options, correctOptionIndex: 0 };
    });
  }

  private compileHoerenZuerst(): HoerenZuerst | undefined {
    const source = this.lessonSource.hoerenZuerst;
    if (!source) return undefined;
    if (this.lessonSource.dialogue.length === 0) this.yamlSource.report(['hoerenZuerst'], 'hoerenZuerst reproduce el diálogo, pero la lección no tiene diálogo');
    return { instructionGerman: source.instructionGerman, questions: this.compileQuestions(source.questions, ['hoerenZuerst', 'questions']) };
  }

  private compileGapExercises(): (GapExercise | null)[] {
    return this.lessonSource.kurzGeuebt.map((gapSource, gapIndex) => {
      const gapPath = ['kurzGeuebt', gapIndex];
      if (gapSource.sentence.split(GAP_MARKER).length !== 2) this.yamlSource.report([...gapPath, 'sentence'], `la frase necesita exactamente un hueco "${GAP_MARKER}"`);
      this.checkChoice(gapPath, gapSource.options, 0);
      const id = this.globalId(gapSource.id, [...gapPath, 'id']);
      const solutionText = gapSource.sentence.replace(GAP_MARKER, gapSource.options[0] ?? '');
      const solution = this.spoken([...gapPath, 'sentence'], solutionText, NARRATOR_CHARACTER_ID);
      if (!solution) return null;
      return { id, instructionGerman: gapSource.instructionGerman, sentenceWithGap: gapSource.sentence, options: gapSource.options, correctOptionIndex: 0, solution };
    });
  }

  private compileLesen(lesenSource: LesenSource): Lesen | null {
    const path = ['lesen'];
    if (lesenSource.documentType === 'message' && !lesenSource.senderName) this.yamlSource.report([...path, 'senderName'], 'un documento "message" (SMS) necesita "senderName"');
    const documentLines = documentLinesOf(lesenSource.document);
    const glossary = lesenSource.glossary.map((glossarySource, entryIndex): GlossaryEntry | null => {
      const entryPath = [...path, 'glossary', entryIndex];
      const id = this.globalId(glossarySource.id, [...entryPath, 'id']);
      const french = this.spoken([...entryPath, 'french'], glossarySource.french, NARRATOR_CHARACTER_ID);
      return french ? { id, french, german: glossarySource.german } : null;
    });
    if (glossary.includes(null)) return null;
    const compiledGlossary = glossary as GlossaryEntry[];
    const glossaryTerms = compiledGlossary.map((glossaryEntry) => ({ id: glossaryEntry.id, french: glossaryEntry.french.sentence.cleanText }));
    const segmentedLines = documentLines.map((lineText) => (lineText === '' ? [] : segmentDocumentLine(lineText, glossaryTerms)));
    const tappedIds = new Set(segmentedLines.flat().map((segment) => segment.glossaryId));
    compiledGlossary.forEach((glossaryEntry, entryIndex) => {
      if (!tappedIds.has(glossaryEntry.id)) this.yamlSource.report([...path, 'glossary', entryIndex, 'french'], `«${glossaryEntry.french.sentence.cleanText}» no aparece en el documento`);
    });
    return {
      titleGerman: lesenSource.titleGerman,
      introGerman: lesenSource.introGerman,
      documentType: lesenSource.documentType,
      ...(lesenSource.senderName ? { senderName: lesenSource.senderName } : {}),
      documentLines: segmentedLines,
      glossary: compiledGlossary,
      questions: this.compileQuestions(lesenSource.questions, [...path, 'questions']),
      ...(lesenSource.noteGerman ? { noteGerman: lesenSource.noteGerman } : {}),
    };
  }

  private compileSchreiben(schreibenSource: NonNullable<LessonSource['schreiben']>): Schreiben | null {
    const path = ['schreiben'];
    const id = this.globalId(schreibenSource.id, [...path, 'id']);
    let receivedMessage: Schreiben['receivedMessage'];
    if (schreibenSource.receivedMessage) {
      const { from, text } = schreibenSource.receivedMessage;
      const spoken = this.spoken([...path, 'receivedMessage', 'text'], text, from, [...path, 'receivedMessage', 'from']);
      const sender = this.context.charactersById.get(from);
      if (!spoken || !sender) return null;
      receivedMessage = { senderName: sender.displayName, spoken };
    }
    return {
      id,
      titleGerman: schreibenSource.titleGerman,
      ...(schreibenSource.introGerman ? { introGerman: schreibenSource.introGerman } : {}),
      ...(receivedMessage ? { receivedMessage } : {}),
      taskGerman: schreibenSource.taskGerman,
      modelAnswers: schreibenSource.modelAnswers,
      helpBlocks: schreibenSource.helpBlocks,
      ...(schreibenSource.noteForModel ? { noteForModel: schreibenSource.noteForModel } : {}),
    };
  }

  /** PRD 4.1: the seven steps. Missing recommended parts are warnings; lesen/schreiben is required. */
  private checkLessonSteps(): void {
    const source = this.lessonSource;
    if (Boolean(source.lesen) === Boolean(source.schreiben)) {
      this.yamlSource.report([source.lesen ? 'schreiben' : 'id'], 'cada lección necesita exactamente uno de "lesen" o "schreiben" (paso 6)');
    }
    if (!source.hoerenZuerst) this.yamlSource.warn(['id'], 'falta "hoerenZuerst" (paso 1: escucha previa sin texto)');
    if (source.kurzGeuebt.length !== RECOMMENDED_GAP_EXERCISE_COUNT) {
      this.yamlSource.warn(source.kurzGeuebt.length > 0 ? ['kurzGeuebt'] : ['microExplanation'], `"kurzGeuebt" tiene ${source.kurzGeuebt.length} ejercicios; se recomiendan ${RECOMMENDED_GAP_EXERCISE_COUNT} (paso 4)`);
    }
    if (source.speaking.length < RECOMMENDED_SPEAKING_COUNT) {
      this.yamlSource.warn(['speaking'], `solo ${source.speaking.length} ejercicios de habla; se recomiendan al menos ${RECOMMENDED_SPEAKING_COUNT} (paso 5)`);
    }
  }

  compile(): Lesson | null {
    const source = this.lessonSource;
    this.checkLessonSteps();

    const vocabulary = source.vocabulary.map((card, cardIndex): VocabularyCard | null => {
      const cardPath = ['vocabulary', cardIndex];
      const id = this.globalId(card.id, [...cardPath, 'id']);
      const term = this.spoken([...cardPath, 'french'], card.french, NARRATOR_CHARACTER_ID);
      const example = this.spoken([...cardPath, 'example'], card.example, NARRATOR_CHARACTER_ID);
      return term && example ? { id, term, german: card.german, example } : null;
    });

    const dialogue = source.dialogue.map((dialogueEntry, lineIndex): DialogueLine | null => {
      const linePath = ['dialogue', lineIndex, 'line'];
      const lineMatch = DIALOGUE_LINE_PATTERN.exec(dialogueEntry.line.trim());
      if (!lineMatch) {
        this.yamlSource.report(linePath, 'una línea de diálogo empieza con "@personaje: ", p. ej. "@claire: Bonjour !"');
        return null;
      }
      const speakerId = lineMatch[1] as string;
      const lineText = lineMatch[2] as string;
      const prefixLength = dialogueEntry.line.trim().length - lineText.length;
      const sentence = this.marked(linePath, lineText);
      if (!sentence && this.yamlSource.diagnostics.length > 0) {
        // shift the markup column by the "@speaker: " prefix
        const lastDiagnostic = this.yamlSource.diagnostics[this.yamlSource.diagnostics.length - 1] as ContentDiagnostic;
        lastDiagnostic.column += prefixLength;
      }
      const voiceName = this.voiceOf(speakerId, linePath);
      if (!sentence || !voiceName) return null;
      return { id: `${this.lessonId}/d${lineIndex + 1}`, spoken: { sentence, speakerId, audio: sentenceAudioFor(sentence.cleanText, voiceName) }, german: dialogueEntry.german };
    });

    const hoerenZuerst = this.compileHoerenZuerst();
    const kurzGeuebt = this.compileGapExercises();
    const speaking = source.speaking.map((exercise, exerciseIndex) => this.compileSpeaking(exercise, ['speaking', exerciseIndex]));
    const lesen = source.lesen ? this.compileLesen(source.lesen) : undefined;
    const schreiben = source.schreiben ? this.compileSchreiben(source.schreiben) : undefined;
    const miniGame = this.compileGame(source.miniGame, ['miniGame']) as MiniGame | null;
    const canDoChallenge = source.canDoChallenge.map((item, itemIndex) => this.compileGame(item, ['canDoChallenge', itemIndex]) as ChallengeItem | null);
    if (source.skippableWithChallenge && source.canDoChallenge.length === 0) {
      this.yamlSource.report(['skippableWithChallenge'], 'skippableWithChallenge: true necesita ítems en "canDoChallenge"');
    }

    if (
      vocabulary.includes(null) ||
      dialogue.includes(null) ||
      speaking.includes(null) ||
      kurzGeuebt.includes(null) ||
      lesen === null ||
      schreiben === null ||
      !miniGame ||
      canDoChallenge.includes(null) ||
      this.yamlSource.diagnostics.length > 0
    ) {
      return null;
    }

    const compiledVocabulary = vocabulary as VocabularyCard[];
    const compiledSpeaking = speaking as SpeakingExercise[];
    const compiledGapExercises = kurzGeuebt as GapExercise[];
    const lesson: Lesson = {
      schemaVersion: CONTENT_SCHEMA_VERSION,
      id: this.lessonId,
      episodeId: this.context.episodeId,
      order: source.order,
      titleGerman: source.titleGerman,
      goalGerman: source.goalGerman,
      skippableWithChallenge: source.skippableWithChallenge,
      scene: { illustration: `${this.context.episodeId}-${source.scene.illustration}`, description: source.scene.description },
      ...(hoerenZuerst ? { hoerenZuerst } : {}),
      vocabulary: compiledVocabulary,
      vocabularySituationGerman: source.vocabularySituationGerman,
      dialogue: dialogue as DialogueLine[],
      microExplanation: source.microExplanation,
      kurzGeuebt: compiledGapExercises,
      speaking: compiledSpeaking,
      ...(lesen ? { lesen } : {}),
      ...(schreiben ? { schreiben } : {}),
      miniGame,
      canDoChallenge: canDoChallenge as ChallengeItem[],
      reviewItems: buildReviewItems(compiledVocabulary, compiledSpeaking, compiledGapExercises),
    };
    return lessonSchema.parse(lesson);
  }
}

/** PRD 5.1: words, expressions and whole sentences enter spaced repetition when the lesson is finished. */
export function buildReviewItems(vocabulary: readonly VocabularyCard[], speaking: readonly SpeakingExercise[], gapExercises: readonly GapExercise[] = []): ReviewItem[] {
  const vocabularyItems: ReviewItem[] = vocabulary.map((card) => ({ id: card.id, kind: 'vocabulary', french: card.term, german: card.german, alternativeAnswers: [] }));
  const sentenceItems: ReviewItem[] = [];
  for (const exercise of speaking) {
    if (exercise.type === 'nachsprechen') {
      sentenceItems.push({ id: exercise.id, kind: 'sentence', french: exercise.model, ...(exercise.german ? { german: exercise.german } : {}), alternativeAnswers: [] });
    } else if (exercise.type === 'katrinsSatz' && !exercise.openEvaluation) {
      sentenceItems.push({ id: exercise.id, kind: 'sentence', french: exercise.model, german: exercise.instructionGerman, germanIsInstruction: true, alternativeAnswers: exercise.acceptedAnswers.slice(1) });
    }
  }
  // PRD 4.11: the Kurz geübt items enter the review as grammar items (the complete sentence + its gap).
  const grammarItems: ReviewItem[] = gapExercises.map((gapExercise) => ({
    id: gapExercise.id,
    kind: 'grammar',
    french: gapExercise.solution,
    alternativeAnswers: [],
    gap: { sentenceWithGap: gapExercise.sentenceWithGap, options: gapExercise.options, correctOptionIndex: gapExercise.correctOptionIndex },
  }));
  return [...vocabularyItems, ...sentenceItems, ...grammarItems];
}

export function compileLessonSource(sourceText: string, context: LessonCompileContext): LessonCompileResult {
  const yamlSource = new YamlSource(sourceText, context.filePath);
  if (yamlSource.hasSyntaxErrors) return { lesson: null, diagnostics: yamlSource.diagnostics, warnings: [] };
  const parsedSource = lessonSourceSchema.safeParse(yamlSource.toPlainObject());
  if (!parsedSource.success) {
    reportZodIssues(yamlSource, parsedSource.error);
    return { lesson: null, diagnostics: yamlSource.diagnostics, warnings: [] };
  }
  const lesson = new LessonCompiler(yamlSource, parsedSource.data, context).compile();
  return { lesson, diagnostics: yamlSource.diagnostics, warnings: yamlSource.warnings };
}
