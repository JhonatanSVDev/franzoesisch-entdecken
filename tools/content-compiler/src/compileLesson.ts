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
  type HoerUndTippItem,
  type Lesen,
  type Lesson,
  type ReadingDocument,
  type Schreiben,
  type MarkedSentence,
  type MarkupStyle,
  type MiniGame,
  type ReviewItem,
  type SpeakingExercise,
  type SpokenSentence,
  type VocabularyCard,
} from '@franzoesisch/content-schema';
import type { z } from 'zod';
import { sentenceAudioFor, type AudioRendering } from './audioNaming';
import type { ContentDiagnostic } from './diagnostics';
import { MarkupError, parseMarkup } from './markup/parseMarkup';
import {
  lessonSourceSchema,
  type ChallengeItemSource,
  type GapExerciseSource,
  type LesenSource,
  type LessonSource,
  type ReadingDocumentSource,
  type MiniGameSource,
  type SpeakingSource,
} from './sourceSchema';
import { YamlSource, type SourcePath } from './yamlSource';

export const NARRATOR_CHARACTER_ID = 'narrator';
const DIALOGUE_LINE_PATTERN = /^@([a-z]+):\s*(.+)$/s;
/** «11:02»: an option of a «Welcher Zug?» departure board (optionStyle trainDeparture). */
const DEPARTURE_TIME_PATTERN = /^([01]?\d|2[0-3]):[0-5]\d$/;

export interface LessonCompileContext {
  filePath: string;
  episodeId: string;
  charactersById: ReadonlyMap<string, Character>;
  /** PRD v7 6.3; "full" when absent. */
  markupStyle?: MarkupStyle;
}

/** Light markup (PRD v7 6.3): a dialogue line may carry liaisons, but no silent letters or gender groups. */
export function hasMarkupBeyondLiaisons(sentence: MarkedSentence): boolean {
  return sentence.words.some((word) => word.genderGroup !== undefined || word.segments.some((segment) => segment.isSilent));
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
    segments.push({
      text: lineText.slice(segmentStart, position),
      ...(glossaryId ? { glossaryId } : {}),
    });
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
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[.,!?;:…«»"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoSolutionTokens(text: string): string[] {
  return text.split(/\s+/).filter(Boolean).sort();
}

/**
 * The parts every content file shares (lessons, the level test): marked sentences with audio, choices,
 * questions, gaps, documents and speaking exercises. Ids are local to the file and prefixed with idPrefix.
 */
export class SourceCompiler {
  private readonly usedLocalIds = new Map<string, SourcePath>();

  constructor(
    protected readonly yamlSource: YamlSource,
    protected readonly idPrefix: string,
    protected readonly charactersById: ReadonlyMap<string, Character>,
  ) {}

  protected globalId(localId: string, path: SourcePath): string {
    if (this.usedLocalIds.has(localId)) this.yamlSource.report(path, `id "${localId}" repetido en este archivo`);
    this.usedLocalIds.set(localId, path);
    return `${this.idPrefix}/${localId}`;
  }

  protected marked(path: SourcePath, markedText: string): MarkedSentence | null {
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

  protected voiceOf(speakerId: string, path: SourcePath): string | null {
    const character = this.charactersById.get(speakerId);
    if (!character) {
      this.yamlSource.report(path, `personaje desconocido "${speakerId}" (no está en characters.json)`);
      return null;
    }
    return character.voiceName;
  }

  /** How the speaker's audio is rendered: the sentence's own rendering plus the speaker's pitch, if any. */
  protected voiceRenderingOf(speakerId: string, audioRendering: AudioRendering): AudioRendering {
    const voicePitch = this.charactersById.get(speakerId)?.voicePitch;
    return voicePitch ? { ...audioRendering, voicePitch } : audioRendering;
  }

  protected spoken(
    path: SourcePath,
    markedText: string,
    speakerId: string,
    speakerPath: SourcePath = path,
    audioRendering: AudioRendering = {},
  ): SpokenSentence | null {
    const sentence = this.marked(path, markedText);
    const voiceName = this.voiceOf(speakerId, speakerPath);
    if (!sentence || !voiceName) return null;
    return {
      sentence,
      speakerId,
      audio: sentenceAudioFor(sentence.cleanText, voiceName, this.voiceRenderingOf(speakerId, audioRendering)),
      ...audioRendering,
    };
  }

  protected checkChoice(path: SourcePath, options: readonly string[], correctOption: number): void {
    if (correctOption >= options.length) {
      this.yamlSource.report([...path, 'correctOption'], `correctOption ${correctOption} no existe: hay ${options.length} opciones (se cuenta desde 0)`);
    }
    if (new Set(options).size !== options.length) this.yamlSource.report([...path, 'options'], 'hay opciones repetidas');
  }

  protected checkRequiredWords(path: SourcePath, requiredWords: readonly string[], answers: readonly string[]): void {
    const normalizedAnswers = answers.map(normalizeForWordCheck);
    requiredWords.forEach((requiredWord, wordIndex) => {
      const normalizedRequiredWord = normalizeForWordCheck(requiredWord);
      if (!normalizedAnswers.some((normalizedAnswer) => ` ${normalizedAnswer} `.includes(` ${normalizedRequiredWord} `))) {
        this.yamlSource.report([...path, wordIndex], `"${requiredWord}" no aparece en ninguna de las respuestas de ejemplo`);
      }
    });
  }

  protected compileGame(game: MiniGameSource | ChallengeItemSource, path: SourcePath): MiniGame | ChallengeItem | null {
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
        return {
          type: 'satzBauen',
          id,
          instructionGerman: game.instructionGerman,
          blocks: game.blocks,
          solution,
        };
      }
      case 'multipleChoice': {
        const items = game.items.map((item, itemIndex) => {
          const itemPath = [...path, 'items', itemIndex];
          this.checkChoice(itemPath, item.options, item.correctOption);
          const prompt = this.marked([...itemPath, 'prompt'], item.prompt);
          return prompt
            ? {
                prompt,
                options: item.options,
                correctOptionIndex: item.correctOption,
              }
            : null;
        });
        if (items.some((item) => item === null)) return null;
        return {
          type: 'multipleChoice',
          id,
          instructionGerman: game.instructionGerman,
          items: items.filter((item) => item !== null),
        };
      }
      case 'zuordnen': {
        const leftSides = game.pairs.map((pair) => pair.left);
        const rightSides = game.pairs.map((pair) => pair.right);
        if (new Set(leftSides).size !== leftSides.length || new Set(rightSides).size !== rightSides.length) {
          this.yamlSource.report([...path, 'pairs'], 'zuordnen: cada lado de las parejas debe ser único');
        }
        return {
          type: 'zuordnen',
          id,
          instructionGerman: game.instructionGerman,
          pairs: game.pairs,
        };
      }
      case 'hoerenUndWaehlen': {
        const speakerId = game.speaker ?? NARRATOR_CHARACTER_ID;
        const items = game.items.map((item, itemIndex) => {
          const itemPath = [...path, 'items', itemIndex];
          this.checkChoice(itemPath, item.options, item.correctOption);
          if (game.optionStyle === 'trainDeparture') {
            item.options.forEach((option, optionIndex) => {
              if (!DEPARTURE_TIME_PATTERN.test(option)) this.yamlSource.report([...itemPath, 'options', optionIndex], `optionStyle trainDeparture: "${option}" no es una hora como «11:02»`);
            });
          }
          const spoken = this.spoken([...itemPath, 'audioText'], item.audioText, speakerId, [...path, 'speaker']);
          return spoken
            ? {
                spoken,
                options: item.options,
                correctOptionIndex: item.correctOption,
              }
            : null;
        });
        if (items.some((item) => item === null)) return null;
        return {
          type: 'hoerenUndWaehlen',
          id,
          instructionGerman: game.instructionGerman,
          items: items.filter((item) => item !== null),
          ...(game.optionStyle ? { optionStyle: game.optionStyle } : {}),
        };
      }
      case 'kategorisieren': {
        const categoryIndexByName = new Map(game.categories.map((categoryName, categoryIndex) => [categoryName, categoryIndex]));
        if (categoryIndexByName.size !== game.categories.length) this.yamlSource.report([...path, 'categories'], 'hay categorías repetidas');
        if (new Set(game.items.map((item) => item.text)).size !== game.items.length) this.yamlSource.report([...path, 'items'], 'hay elementos repetidos');
        const items = game.items.map((item, itemIndex) => {
          const categoryIndex = categoryIndexByName.get(item.category);
          if (categoryIndex === undefined) {
            this.yamlSource.report([...path, 'items', itemIndex, 'category'], `«${item.category}» no está en "categories" (${game.categories.join(' · ')})`);
            return null;
          }
          return { text: item.text, categoryIndex };
        });
        const usedCategoryIndexes = new Set(items.map((item) => item?.categoryIndex));
        game.categories.forEach((categoryName, categoryIndex) => {
          if (!usedCategoryIndexes.has(categoryIndex)) this.yamlSource.report([...path, 'categories', categoryIndex], `ningún elemento va en «${categoryName}»`);
        });
        if (items.some((item) => item === null)) return null;
        return {
          type: 'kategorisieren',
          id,
          instructionGerman: game.instructionGerman,
          categories: game.categories,
          items: items.filter((item) => item !== null),
        };
      }
      case 'reihenfolge': {
        const sentences = game.sentencesInOrder.map((sentenceText, sentenceIndex) => this.marked([...path, 'sentencesInOrder', sentenceIndex], sentenceText)?.cleanText ?? null);
        if (sentences.some((sentence) => sentence === null)) return null;
        const cleanSentences = sentences.filter((sentence): sentence is string => sentence !== null);
        if (new Set(cleanSentences).size !== cleanSentences.length) this.yamlSource.report([...path, 'sentencesInOrder'], 'hay frases repetidas');
        return {
          type: 'reihenfolge',
          id,
          instructionGerman: game.instructionGerman,
          sentencesInOrder: cleanSentences,
        };
      }
      case 'hoerUndTipp': {
        const speakerId = game.speaker ?? NARRATOR_CHARACTER_ID;
        const items = game.items.map((item, itemIndex): HoerUndTippItem | null => {
          const itemPath = [...path, 'items', itemIndex];
          if (item.kind === 'spelling') {
            if (item.audioText) this.yamlSource.report([...itemPath, 'audioText'], 'un deletreo no lleva "audioText": la app lee "answer" letra por letra');
            if (!/^[\p{L}' -]+$/u.test(item.answer)) this.yamlSource.report([...itemPath, 'answer'], 'un deletreo solo lleva letras (p. ej. "Weber")');
            const spoken = this.spoken([...itemPath, 'answer'], item.answer, speakerId, [...path, 'speaker'], { spellOut: true });
            return spoken ? { answerKind: 'spelling', answer: item.answer, spoken, ...(item.challengeOnly ? { challengeOnly: true } : {}) } : null;
          }
          if (!/^[0-9 ]+$/.test(item.answer)) this.yamlSource.report([...itemPath, 'answer'], 'un número de teléfono solo lleva cifras y espacios, p. ej. "04 78 12 34 56"');
          if (!item.audioText) {
            this.yamlSource.report([...itemPath, 'audioText'], 'un número de teléfono necesita "audioText": cómo se dice, en pares');
            return null;
          }
          const spoken = this.spoken([...itemPath, 'audioText'], item.audioText, speakerId, [...path, 'speaker']);
          return spoken ? { answerKind: 'phoneNumber', answer: item.answer, spoken, ...(item.challengeOnly ? { challengeOnly: true } : {}) } : null;
        });
        if (game.items.every((item) => item.challengeOnly)) this.yamlSource.report([...path, 'items'], 'hace falta al menos un elemento sin challengeOnly');
        if (items.some((item) => item === null)) return null;
        return {
          type: 'hoerUndTipp',
          id,
          instructionGerman: game.instructionGerman,
          items: items.filter((item): item is HoerUndTippItem => item !== null),
        };
      }
      case 'sprechen': {
        const suggestedAnswer = this.spoken([...path, 'suggestedAnswer'], game.suggestedAnswer, 'katrin');
        if (!suggestedAnswer) return null;
        this.checkRequiredWords([...path, 'requiredWords'], game.requiredWords, [suggestedAnswer.sentence.cleanText]);
        return {
          type: 'sprechen',
          id,
          instructionGerman: game.instructionGerman,
          suggestedAnswer,
          requiredWords: game.requiredWords,
        };
      }
    }
  }

  protected compileSpeaking(exercise: SpeakingSource, path: SourcePath): SpeakingExercise | null {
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
        const acceptedAnswers = exercise.acceptedAnswers.map(
          (answer, answerIndex) => this.marked([...path, 'acceptedAnswers', answerIndex], answer)?.cleanText ?? null,
        );
        const firstAnswer = exercise.acceptedAnswers[0] as string;
        const model = this.spoken([...path, 'acceptedAnswers', 0], firstAnswer, 'katrin');
        const cleanAnswers = acceptedAnswers.filter((answer): answer is string => answer !== null);
        this.checkRequiredWords([...path, 'requiredWords'], exercise.requiredWords, cleanAnswers);
        const isReferenceEvaluation = exercise.evaluation === 'reference';
        if (isReferenceEvaluation && exercise.openEvaluation) {
          this.yamlSource.report([...path, 'evaluation'], 'evaluation "reference" no se combina con openEvaluation: se compara con una sola frase de referencia');
        }
        if (isReferenceEvaluation && exercise.acceptedAnswers.length !== 1) {
          this.yamlSource.report([...path, 'acceptedAnswers'], 'con evaluation "reference" hace falta exactamente una respuesta (la frase de referencia)');
        }
        if (!model || cleanAnswers.length !== acceptedAnswers.length) return null;
        return {
          type: 'katrinsSatz',
          id,
          instructionGerman: exercise.instructionGerman,
          acceptedAnswers: cleanAnswers,
          model,
          requiredWords: exercise.requiredWords,
          openEvaluation: exercise.openEvaluation,
          ...(isReferenceEvaluation ? { evaluation: 'reference' as const, referenceUnreliableWords: [], referenceWordScores: [] } : {}),
        };
      }
      case 'freieAntwort': {
        const question = this.spoken([...path, 'question'], exercise.question, exercise.speaker, [...path, 'speaker']);
        const suggestedAnswer = this.spoken([...path, 'suggestedAnswer'], exercise.suggestedAnswer, 'katrin');
        const validExamples = exercise.validExamples.map(
          (example, exampleIndex) => this.marked([...path, 'validExamples', exampleIndex], example)?.cleanText ?? null,
        );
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

  protected compileQuestions(
    questions: readonly {
      id: string;
      questionGerman: string;
      options: string[];
      challengeOnly?: boolean;
    }[],
    path: SourcePath,
    { allowChallengeOnly = true }: { allowChallengeOnly?: boolean } = {},
  ): ComprehensionQuestion[] {
    if (questions.length > 0 && questions.every((question) => question.challengeOnly))
      this.yamlSource.report(path, 'hace falta al menos una pregunta sin challengeOnly (Entspannt y Normal no verían ninguna)');
    return questions.map((question, questionIndex) => {
      const questionPath = [...path, questionIndex];
      this.checkChoice(questionPath, question.options, 0);
      if (question.challengeOnly && !allowChallengeOnly)
        this.yamlSource.report([...questionPath, 'challengeOnly'], 'challengeOnly no se usa aquí (solo en lecciones)');
      return {
        id: this.globalId(question.id, [...questionPath, 'id']),
        questionGerman: question.questionGerman,
        options: question.options,
        correctOptionIndex: 0,
        ...(question.challengeOnly && allowChallengeOnly ? { challengeOnly: true } : {}),
      };
    });
  }

  protected compileGap(gapSource: GapExerciseSource, gapPath: SourcePath): GapExercise | null {
    if (gapSource.sentence.split(GAP_MARKER).length !== 2)
      this.yamlSource.report([...gapPath, 'sentence'], `la frase necesita exactamente un hueco "${GAP_MARKER}"`);
    this.checkChoice(gapPath, gapSource.options, 0);
    const id = this.globalId(gapSource.id, [...gapPath, 'id']);
    const solutionText = gapSource.sentence.replace(GAP_MARKER, gapSource.options[0] ?? '');
    const solution = this.spoken([...gapPath, 'sentence'], solutionText, NARRATOR_CHARACTER_ID);
    if (!solution) return null;
    return {
      id,
      instructionGerman: gapSource.instructionGerman,
      sentenceWithGap: gapSource.sentence,
      options: gapSource.options,
      correctOptionIndex: 0,
      solution,
    };
  }

  protected compileLesen(lesenSource: LesenSource, path: SourcePath, questionOptions: { allowChallengeOnly?: boolean } = {}): Lesen | null {
    const readingDocument = this.compileReadingDocument(lesenSource, path);
    if (!readingDocument) return null;
    return {
      ...readingDocument,
      questions: this.compileQuestions(lesenSource.questions, [...path, 'questions'], questionOptions),
      ...(lesenSource.noteGerman ? { noteGerman: lesenSource.noteGerman } : {}),
      ...(lesenSource.culturalNoteGerman ? { culturalNoteGerman: lesenSource.culturalNoteGerman } : {}),
    };
  }

  /** The document itself (Lesen and the season epilogue): lines split into tappable glossary words. */
  protected compileReadingDocument(documentSource: ReadingDocumentSource, path: SourcePath): ReadingDocument | null {
    if ((documentSource.documentType === 'message' || documentSource.documentType === 'email') && !documentSource.senderName)
      this.yamlSource.report([...path, 'senderName'], `un documento "${documentSource.documentType}" necesita "senderName"`);
    if (documentSource.subject && documentSource.documentType !== 'email') this.yamlSource.report([...path, 'subject'], '"subject" solo se usa en documentType: email');
    const isGroupChat = documentSource.documentType === 'groupChat';
    if (isGroupChat && !documentSource.groupChat) this.yamlSource.report([...path, 'groupChat'], 'un documento "groupChat" necesita "groupChat" (groupName, memberCount, messages)');
    if (!isGroupChat && documentSource.groupChat) this.yamlSource.report([...path, 'groupChat'], '"groupChat" solo se usa en documentType: groupChat');
    if (documentSource.groupChat && documentSource.document) this.yamlSource.report([...path, 'document'], 'un chat de grupo lleva sus mensajes en "groupChat.messages", no en "document"');
    if (!documentSource.groupChat && !documentSource.document) this.yamlSource.report([...path, 'document'], 'falta "document"');
    // A group chat is also written out as plain lines («Sender : text»): a reader that does not know
    // group chats shows those, and the glossary words are looked up in them.
    const chatMessageLines = (documentSource.groupChat?.messages ?? []).map((message) => documentLinesOf(message.text));
    const documentLines = documentSource.groupChat
      ? documentSource.groupChat.messages.flatMap((message, messageIndex) =>
          (chatMessageLines[messageIndex] ?? []).map((lineText, lineIndex) => (lineIndex === 0 ? `${message.sender} : ${lineText}` : lineText)),
        )
      : documentLinesOf(documentSource.document ?? '');
    const glossary = documentSource.glossary.map((glossarySource, entryIndex): GlossaryEntry | null => {
      const entryPath = [...path, 'glossary', entryIndex];
      const id = this.globalId(glossarySource.id, [...entryPath, 'id']);
      const french = this.spoken([...entryPath, 'french'], glossarySource.french, NARRATOR_CHARACTER_ID);
      return french ? { id, french, german: glossarySource.german } : null;
    });
    if (glossary.includes(null)) return null;
    const compiledGlossary = glossary as GlossaryEntry[];
    const glossaryTerms = compiledGlossary.map((glossaryEntry) => ({
      id: glossaryEntry.id,
      french: glossaryEntry.french.sentence.cleanText,
    }));
    const segmentLines = (lines: readonly string[]): DocumentSegment[][] => lines.map((lineText) => (lineText === '' ? [] : segmentDocumentLine(lineText, glossaryTerms)));
    const segmentedLines = segmentLines(documentLines);
    const groupChat = documentSource.groupChat
      ? {
          groupName: documentSource.groupChat.groupName,
          memberCount: documentSource.groupChat.memberCount,
          messages: documentSource.groupChat.messages.map((message, messageIndex) => ({ senderName: message.sender, lines: segmentLines(chatMessageLines[messageIndex] ?? []) })),
        }
      : undefined;
    const tappedIds = new Set(segmentedLines.flat().map((segment) => segment.glossaryId));
    compiledGlossary.forEach((glossaryEntry, entryIndex) => {
      if (!tappedIds.has(glossaryEntry.id))
        this.yamlSource.report([...path, 'glossary', entryIndex, 'french'], `«${glossaryEntry.french.sentence.cleanText}» no aparece en el documento`);
    });
    return {
      titleGerman: documentSource.titleGerman,
      introGerman: documentSource.introGerman,
      documentType: documentSource.documentType,
      ...(documentSource.senderName ? { senderName: documentSource.senderName } : {}),
      ...(documentSource.subject ? { subject: documentSource.subject } : {}),
      documentLines: segmentedLines,
      glossary: compiledGlossary,
      ...(groupChat ? { groupChat } : {}),
    };
  }
}

class LessonCompiler extends SourceCompiler {
  private readonly lessonId: string;

  constructor(
    yamlSource: YamlSource,
    private readonly lessonSource: LessonSource,
    private readonly context: LessonCompileContext,
  ) {
    super(yamlSource, lessonSource.id, context.charactersById);
    this.lessonId = lessonSource.id;
  }

  private compileHoerenZuerst(): HoerenZuerst | undefined {
    const source = this.lessonSource.hoerenZuerst;
    if (!source) return undefined;
    if (this.lessonSource.dialogue.length === 0)
      this.yamlSource.report(['hoerenZuerst'], 'hoerenZuerst reproduce el diálogo, pero la lección no tiene diálogo');
    return {
      instructionGerman: source.instructionGerman,
      questions: this.compileQuestions(source.questions, ['hoerenZuerst', 'questions']),
    };
  }

  private compileSchreiben(schreibenSource: NonNullable<LessonSource['schreiben']>): Schreiben | null {
    const path = ['schreiben'];
    const id = this.globalId(schreibenSource.id, [...path, 'id']);
    let receivedMessage: Schreiben['receivedMessage'];
    if (schreibenSource.receivedMessage) {
      const { from, text } = schreibenSource.receivedMessage;
      const spoken = this.spoken([...path, 'receivedMessage', 'text'], text, from, [...path, 'receivedMessage', 'from']);
      const sender = this.charactersById.get(from);
      if (!spoken || !sender) return null;
      receivedMessage = { senderName: sender.displayName, spoken };
    }
    return {
      id,
      titleGerman: schreibenSource.titleGerman,
      ...(schreibenSource.introGerman ? { introGerman: schreibenSource.introGerman } : {}),
      ...(schreibenSource.form ? { form: schreibenSource.form } : {}),
      ...(schreibenSource.tipGerman ? { tipGerman: schreibenSource.tipGerman } : {}),
      ...(receivedMessage ? { receivedMessage } : {}),
      taskGerman: schreibenSource.taskGerman,
      modelAnswers: schreibenSource.modelAnswers,
      helpBlocks: schreibenSource.helpBlocks,
      ...(schreibenSource.noteForModel ? { noteForModel: schreibenSource.noteForModel } : {}),
      ...(schreibenSource.writingCriteria ? { writingCriteria: schreibenSource.writingCriteria } : {}),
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
      this.yamlSource.warn(
        source.kurzGeuebt.length > 0 ? ['kurzGeuebt'] : ['microExplanation'],
        `"kurzGeuebt" tiene ${source.kurzGeuebt.length} ejercicios; se recomiendan ${RECOMMENDED_GAP_EXERCISE_COUNT} (paso 4)`,
      );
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
      if (sentence && this.context.markupStyle === 'light' && hasMarkupBeyondLiaisons(sentence)) {
        this.yamlSource.warn(linePath, 'marcado ligero (markupStyle: light): en los diálogos solo se marcan las liaisons «‿»; quita [ ] y {m:…}/{f:…}');
      }
      if (!sentence || !voiceName) return null;
      const audioRendering: AudioRendering = dialogueEntry.audioEffect ? { audioEffect: dialogueEntry.audioEffect } : {};
      return {
        id: `${this.lessonId}/d${lineIndex + 1}`,
        spoken: {
          sentence,
          speakerId,
          audio: sentenceAudioFor(sentence.cleanText, voiceName, this.voiceRenderingOf(speakerId, audioRendering)),
          ...audioRendering,
        },
        german: dialogueEntry.german,
      };
    });

    const hoerenZuerst = this.compileHoerenZuerst();
    const kurzGeuebt = source.kurzGeuebt.map((gapSource, gapIndex) => this.compileGap(gapSource, ['kurzGeuebt', gapIndex]));
    const speaking = source.speaking.map((exercise, exerciseIndex) => this.compileSpeaking(exercise, ['speaking', exerciseIndex]));
    const lesen = source.lesen ? this.compileLesen(source.lesen, ['lesen']) : undefined;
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
      scene: {
        illustration: `${this.context.episodeId}-${source.scene.illustration}`,
        description: source.scene.description,
      },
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
export function buildReviewItems(
  vocabulary: readonly VocabularyCard[],
  speaking: readonly SpeakingExercise[],
  gapExercises: readonly GapExercise[] = [],
): ReviewItem[] {
  const vocabularyItems: ReviewItem[] = vocabulary.map((card) => ({
    id: card.id,
    kind: 'vocabulary',
    french: card.term,
    german: card.german,
    alternativeAnswers: [],
  }));
  const sentenceItems: ReviewItem[] = [];
  for (const exercise of speaking) {
    if (exercise.type === 'nachsprechen') {
      sentenceItems.push({
        id: exercise.id,
        kind: 'sentence',
        french: exercise.model,
        ...(exercise.german ? { german: exercise.german } : {}),
        alternativeAnswers: [],
      });
    } else if (exercise.type === 'katrinsSatz' && !exercise.openEvaluation) {
      sentenceItems.push({
        id: exercise.id,
        kind: 'sentence',
        french: exercise.model,
        german: exercise.instructionGerman,
        germanIsInstruction: true,
        alternativeAnswers: exercise.acceptedAnswers.slice(1),
      });
    }
  }
  // PRD 4.11: the Kurz geübt items enter the review as grammar items (the complete sentence + its gap).
  const grammarItems: ReviewItem[] = gapExercises.map((gapExercise) => ({
    id: gapExercise.id,
    kind: 'grammar',
    french: gapExercise.solution,
    alternativeAnswers: [],
    gap: {
      sentenceWithGap: gapExercise.sentenceWithGap,
      options: gapExercise.options,
      correctOptionIndex: gapExercise.correctOptionIndex,
    },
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
  return {
    lesson,
    diagnostics: yamlSource.diagnostics,
    warnings: yamlSource.warnings,
  };
}
