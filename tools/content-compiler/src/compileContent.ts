/**
 * Compiles every episode under content/episodes: characters.json + episode.yaml + lesson files.
 * Returns the compiled JSON documents and the list of audio files they reference (for content:build).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { CONTENT_SCHEMA_VERSION, episodeSchema, type Character, type Episode, type Lesson, type SpokenSentence } from '@franzoesisch/content-schema';
import { audioPathFor, type SpeechSpeed } from './audioNaming';
import { compileLessonSource, NARRATOR_CHARACTER_ID, reportZodIssues } from './compileLesson';
import type { ContentDiagnostic } from './diagnostics';
import { charactersSourceSchema, episodeSourceSchema } from './sourceSchema';
import { YamlSource } from './yamlSource';

export interface AudioJob {
  path: string;
  cleanText: string;
  voiceName: string;
  speed: SpeechSpeed;
}

export interface CompiledEpisode {
  episode: Episode;
  lessons: Lesson[];
}

export interface ContentCompileResult {
  episodes: CompiledEpisode[];
  characters: Character[];
  audioJobs: AudioJob[];
  diagnostics: ContentDiagnostic[];
  /** Printed but do not stop the build. */
  warnings: ContentDiagnostic[];
}

function loadCharacters(contentRoot: string, diagnostics: ContentDiagnostic[]): Character[] {
  const charactersPath = join(contentRoot, 'characters.json');
  const displayPath = relative(dirname(contentRoot), charactersPath);
  let rawCharacters: unknown;
  try {
    rawCharacters = JSON.parse(readFileSync(charactersPath, 'utf8'));
  } catch (readError) {
    diagnostics.push({ filePath: displayPath, line: 1, column: 1, message: `no se pudo leer characters.json: ${String(readError)}` });
    return [];
  }
  const parsedCharacters = charactersSourceSchema.safeParse(rawCharacters);
  if (!parsedCharacters.success) {
    for (const zodIssue of parsedCharacters.error.issues) diagnostics.push({ filePath: displayPath, line: 1, column: 1, message: `${zodIssue.path.join('.')}: ${zodIssue.message}` });
    return [];
  }
  if (!parsedCharacters.data.some((character) => character.id === NARRATOR_CHARACTER_ID)) {
    diagnostics.push({ filePath: displayPath, line: 1, column: 1, message: `falta el personaje "${NARRATOR_CHARACTER_ID}" (voz de tarjetas y mini-juegos)` });
  }
  return parsedCharacters.data;
}

function collectSpokenSentences(lesson: Lesson): SpokenSentence[] {
  const spokenSentences: SpokenSentence[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      const candidate = value as Partial<SpokenSentence>;
      if (candidate.sentence && candidate.audio && typeof candidate.speakerId === 'string') spokenSentences.push(candidate as SpokenSentence);
      else Object.values(value).forEach(visit);
    }
  };
  visit(lesson);
  return spokenSentences;
}

export function compileContent(contentRoot: string): ContentCompileResult {
  const diagnostics: ContentDiagnostic[] = [];
  const warnings: ContentDiagnostic[] = [];
  const characters = loadCharacters(contentRoot, diagnostics);
  const charactersById = new Map(characters.map((character) => [character.id, character]));
  const episodesRoot = join(contentRoot, 'episodes');
  const episodeFolders = existsSync(episodesRoot) ? readdirSync(episodesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()) : [];
  const compiledEpisodes: CompiledEpisode[] = [];

  for (const episodeFolder of episodeFolders.sort((first, second) => first.name.localeCompare(second.name))) {
    const episodeFolderPath = join(episodesRoot, episodeFolder.name);
    const episodeFilePath = join(episodeFolderPath, 'episode.yaml');
    const episodeDisplayPath = relative(dirname(contentRoot), episodeFilePath);
    if (!existsSync(episodeFilePath)) {
      diagnostics.push({ filePath: episodeDisplayPath, line: 1, column: 1, message: 'falta episode.yaml' });
      continue;
    }
    const episodeYaml = new YamlSource(readFileSync(episodeFilePath, 'utf8'), episodeDisplayPath);
    const parsedEpisode = episodeYaml.hasSyntaxErrors ? null : episodeSourceSchema.safeParse(episodeYaml.toPlainObject());
    if (parsedEpisode && !parsedEpisode.success) reportZodIssues(episodeYaml, parsedEpisode.error);
    diagnostics.push(...episodeYaml.diagnostics);
    if (!parsedEpisode?.success) continue;
    const episodeSource = parsedEpisode.data;

    const lessons: Lesson[] = [];
    episodeSource.lessonFiles.forEach((lessonFileName, lessonIndex) => {
      const lessonFilePath = join(episodeFolderPath, lessonFileName);
      const lessonDisplayPath = relative(dirname(contentRoot), lessonFilePath);
      if (!existsSync(lessonFilePath)) {
        episodeYaml.report(['lessonFiles', lessonIndex], `no existe el archivo de lección "${lessonFileName}"`);
        diagnostics.push(episodeYaml.diagnostics[episodeYaml.diagnostics.length - 1] as ContentDiagnostic);
        return;
      }
      const lessonResult = compileLessonSource(readFileSync(lessonFilePath, 'utf8'), { filePath: lessonDisplayPath, episodeId: episodeSource.id, charactersById });
      diagnostics.push(...lessonResult.diagnostics);
      warnings.push(...lessonResult.warnings);
      if (!lessonResult.lesson) return;
      if (lessonResult.lesson.order !== lessonIndex + 1) {
        diagnostics.push({ filePath: lessonDisplayPath, line: 1, column: 1, message: `order ${lessonResult.lesson.order} no coincide con su posición ${lessonIndex + 1} en episode.yaml` });
      }
      if (lessons.some((lesson) => lesson.id === lessonResult.lesson?.id)) {
        diagnostics.push({ filePath: lessonDisplayPath, line: 1, column: 1, message: `id de lección "${lessonResult.lesson.id}" repetido` });
      }
      lessons.push(lessonResult.lesson);
    });

    const episode = episodeSchema.parse({
      schemaVersion: CONTENT_SCHEMA_VERSION,
      id: episodeSource.id,
      order: episodeSource.order,
      titleFrench: episodeSource.titleFrench,
      titleGerman: episodeSource.titleGerman,
      lessonIds: lessons.map((lesson) => lesson.id),
      closingCanDoGerman: episodeSource.closingCanDoGerman,
      aiPractice: episodeSource.aiPractice,
      characters,
    });
    compiledEpisodes.push({ episode, lessons });
  }

  if (episodeFolders.length === 0) diagnostics.push({ filePath: relative(dirname(contentRoot), episodesRoot), line: 1, column: 1, message: 'no hay episodios' });

  const audioJobsByPath = new Map<string, AudioJob>();
  for (const { lessons } of compiledEpisodes) {
    for (const lesson of lessons) {
      for (const spokenSentence of collectSpokenSentences(lesson)) {
        const voiceName = charactersById.get(spokenSentence.speakerId)?.voiceName;
        if (!voiceName) continue;
        for (const speed of ['normal', 'slow'] as const) {
          const audioPath = audioPathFor(spokenSentence.sentence.cleanText, voiceName, speed);
          audioJobsByPath.set(audioPath, { path: audioPath, cleanText: spokenSentence.sentence.cleanText, voiceName, speed });
        }
      }
    }
  }

  return { episodes: compiledEpisodes, characters, audioJobs: [...audioJobsByPath.values()], diagnostics, warnings };
}
