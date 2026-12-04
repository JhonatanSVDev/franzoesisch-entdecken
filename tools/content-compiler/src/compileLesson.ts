/**
 * Compiles one lesson source file (YAML + script markup) into the JSON the app reads.
 * All problems are collected (not just the first) and reported with file:line:column.
 */
import {
  CONTENT_SCHEMA_VERSION,
  lessonSchema,
  type ChallengeItem,
  type Character,
  type DialogueLine,
  type Lesson,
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
import { lessonSourceSchema, type ChallengeItemSource, type LessonSource, type MiniGameSource } from './sourceSchema';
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

  compile(): Lesson | null {
    const source = this.lessonSource;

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

    const speaking = source.speaking.map((exercise, exerciseIndex) => this.compileSpeaking(exercise, ['speaking', exerciseIndex]));
    const miniGame = this.compileGame(source.miniGame, ['miniGame']) as MiniGame | null;
    const canDoChallenge = source.canDoChallenge.map((item, itemIndex) => this.compileGame(item, ['canDoChallenge', itemIndex]) as ChallengeItem | null);
    if (source.skippableWithChallenge && source.canDoChallenge.length === 0) {
      this.yamlSource.report(['skippableWithChallenge'], 'skippableWithChallenge: true necesita ítems en "canDoChallenge"');
    }

    if (
      vocabulary.includes(null) ||
      dialogue.includes(null) ||
      speaking.includes(null) ||
      !miniGame ||
      canDoChallenge.includes(null) ||
      this.yamlSource.diagnostics.length > 0
    ) {
      return null;
    }

    const compiledVocabulary = vocabulary as VocabularyCard[];
    const compiledSpeaking = speaking as SpeakingExercise[];
    const lesson: Lesson = {
      schemaVersion: CONTENT_SCHEMA_VERSION,
      id: this.lessonId,
      episodeId: this.context.episodeId,
      order: source.order,
      titleGerman: source.titleGerman,
      goalGerman: source.goalGerman,
      skippableWithChallenge: source.skippableWithChallenge,
      scene: { illustration: `${this.context.episodeId}-${source.scene.illustration}`, description: source.scene.description },
      vocabulary: compiledVocabulary,
      dialogue: dialogue as DialogueLine[],
      microExplanation: source.microExplanation,
      speaking: compiledSpeaking,
      miniGame,
      canDoChallenge: canDoChallenge as ChallengeItem[],
      reviewItems: buildReviewItems(compiledVocabulary, compiledSpeaking),
    };
    return lessonSchema.parse(lesson);
  }
}

/** PRD 5.1: words, expressions and whole sentences enter spaced repetition when the lesson is finished. */
export function buildReviewItems(vocabulary: readonly VocabularyCard[], speaking: readonly SpeakingExercise[]): ReviewItem[] {
  const vocabularyItems: ReviewItem[] = vocabulary.map((card) => ({ id: card.id, kind: 'vocabulary', french: card.term, german: card.german, alternativeAnswers: [] }));
  const sentenceItems: ReviewItem[] = [];
  for (const exercise of speaking) {
    if (exercise.type === 'nachsprechen') {
      sentenceItems.push({ id: exercise.id, kind: 'sentence', french: exercise.model, ...(exercise.german ? { german: exercise.german } : {}), alternativeAnswers: [] });
    } else if (exercise.type === 'katrinsSatz' && !exercise.openEvaluation) {
      sentenceItems.push({ id: exercise.id, kind: 'sentence', french: exercise.model, german: exercise.instructionGerman, germanIsInstruction: true, alternativeAnswers: exercise.acceptedAnswers.slice(1) });
    }
  }
  return [...vocabularyItems, ...sentenceItems];
}

export function compileLessonSource(sourceText: string, context: LessonCompileContext): LessonCompileResult {
  const yamlSource = new YamlSource(sourceText, context.filePath);
  if (yamlSource.hasSyntaxErrors) return { lesson: null, diagnostics: yamlSource.diagnostics };
  const parsedSource = lessonSourceSchema.safeParse(yamlSource.toPlainObject());
  if (!parsedSource.success) {
    reportZodIssues(yamlSource, parsedSource.error);
    return { lesson: null, diagnostics: yamlSource.diagnostics };
  }
  const lesson = new LessonCompiler(yamlSource, parsedSource.data, context).compile();
  return { lesson, diagnostics: yamlSource.diagnostics };
}
