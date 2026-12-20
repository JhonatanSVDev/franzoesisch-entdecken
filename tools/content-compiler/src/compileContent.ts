/**
 * Compiles every episode under content/episodes: characters.json + episode.yaml + lesson files.
 * Returns the compiled JSON documents and the list of audio files they reference (for content:build).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { CONTENT_SCHEMA_VERSION, episodeSchema, type Character, type Episode, type Lesson, type PlacementTest, type Season, type SpokenSentence } from '@franzoesisch/content-schema';
import { audioPathFor, speechTextOf, type AudioRendering, type SpeechSpeed } from './audioNaming';
import { compileLessonSource, NARRATOR_CHARACTER_ID, reportZodIssues } from './compileLesson';
import { compilePlacementSource } from './compilePlacement';
import type { ContentDiagnostic } from './diagnostics';
import { compileEpisodeExtras } from './compileEpisodeExtras';
import { charactersSourceSchema, episodeSourceSchema, seasonsSourceSchema, type CharacterSource, type SeasonsSource } from './sourceSchema';
import { YamlSource } from './yamlSource';

export interface AudioJob extends AudioRendering {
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
  /** Published episodes only: what content:build turns into content/build/publish. */
  episodes: CompiledEpisode[];
  /** Episodes with status "draft" (validated like the others, never published). */
  draftEpisodes: CompiledEpisode[];
  /** Every season with all its episodes; isPublished = a published episode compiled from content/episodes. */
  seasons: Season[];
  /** «Wo stehst du?»; null when content/placement.yaml does not exist. */
  placementTest: PlacementTest | null;
  characters: Character[];
  /** Audio of the published episodes and the level test. */
  audioJobs: AudioJob[];
  /** Audio that only draft episodes use: generated only with --allow-draft, never published. */
  draftAudioJobs: AudioJob[];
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
  for (const message of findMainVoiceConflicts(parsedCharacters.data)) diagnostics.push({ filePath: displayPath, line: 1, column: 1, message });
  return parsedCharacters.data.map(({ id, displayName, voiceName, voicePitch }) => ({ id, displayName, voiceName, ...(voicePitch ? { voicePitch } : {}) }));
}

/**
 * The characters who come back in every season keep their voices to themselves: nobody else may sound
 * like Katrin, Claire, Monsieur Garnier, the narrator or the announcements. Season 2 reuses the voices
 * of season-1 characters who do not come back (Monsieur Laurent, Madame Roux, Thomas …).
 */
export const MAIN_CHARACTER_IDS: readonly string[] = ['katrin', 'claire', 'garnier', 'narrator', 'annonce'];

export function findMainVoiceConflicts(characterSources: readonly CharacterSource[]): string[] {
  const mainCharacterIdByVoice = new Map(
    characterSources.filter((character) => MAIN_CHARACTER_IDS.includes(character.id)).map((character) => [character.voiceName, character.id]),
  );
  return characterSources
    .filter((character) => !MAIN_CHARACTER_IDS.includes(character.id))
    .flatMap((character) =>
      [character.voiceName, character.alternativeVoiceName].flatMap((voiceName) => {
        const mainCharacterId = voiceName ? mainCharacterIdByVoice.get(voiceName) : undefined;
        return mainCharacterId ? [`"${character.id}" usa ${voiceName}, la voz de "${mainCharacterId}": elige otra`] : [];
      }),
    );
}

/** content/seasons.yaml (PRD v7 3.1): the two seasons with every episode, published or announced. */
function loadSeasons(contentRoot: string, diagnostics: ContentDiagnostic[]): SeasonsSource['seasons'] {
  const seasonsPath = join(contentRoot, 'seasons.yaml');
  const displayPath = relative(dirname(contentRoot), seasonsPath);
  if (!existsSync(seasonsPath)) {
    diagnostics.push({ filePath: displayPath, line: 1, column: 1, message: 'falta seasons.yaml (temporadas y episodios)' });
    return [];
  }
  const seasonsYaml = new YamlSource(readFileSync(seasonsPath, 'utf8'), displayPath);
  const parsedSeasons = seasonsYaml.hasSyntaxErrors ? null : seasonsSourceSchema.safeParse(seasonsYaml.toPlainObject());
  if (parsedSeasons && !parsedSeasons.success) reportZodIssues(seasonsYaml, parsedSeasons.error);
  const seasons = parsedSeasons?.success ? parsedSeasons.data.seasons : [];
  const seenEpisodeIds = new Set<string>();
  seasons.forEach((season, seasonIndex) =>
    season.episodes.forEach((seasonEpisode, episodeIndex) => {
      if (seenEpisodeIds.has(seasonEpisode.id)) seasonsYaml.report(['seasons', seasonIndex, 'episodes', episodeIndex, 'id'], `episodio "${seasonEpisode.id}" repetido`);
      seenEpisodeIds.add(seasonEpisode.id);
    }),
  );
  diagnostics.push(...seasonsYaml.diagnostics);
  return seasons;
}

/** content/placement.yaml is optional: without it the app simply does not offer the level test. */
function loadPlacementTest(contentRoot: string, characters: readonly Character[], diagnostics: ContentDiagnostic[], warnings: ContentDiagnostic[]): PlacementTest | null {
  const placementPath = join(contentRoot, 'placement.yaml');
  if (!existsSync(placementPath)) return null;
  const placementResult = compilePlacementSource(readFileSync(placementPath, 'utf8'), relative(dirname(contentRoot), placementPath), characters);
  diagnostics.push(...placementResult.diagnostics);
  warnings.push(...placementResult.warnings);
  return placementResult.placementTest;
}

/** Every spoken sentence inside a lesson, an episode (its epilogue) or the level test. */
function collectSpokenSentences(contentDocument: Lesson | Episode | PlacementTest): SpokenSentence[] {
  const spokenSentences: SpokenSentence[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      const candidate = value as Partial<SpokenSentence>;
      if (candidate.sentence && candidate.audio && typeof candidate.speakerId === 'string') spokenSentences.push(candidate as SpokenSentence);
      else Object.values(value).forEach(visit);
    }
  };
  visit(contentDocument);
  return spokenSentences;
}

function speakerIdsBySharedVoice(contentDocuments: readonly (Lesson | Episode)[], charactersById: ReadonlyMap<string, Character>): [string, Set<string>][] {
  const speakerIdsByVoice = new Map<string, Set<string>>();
  for (const spokenSentence of contentDocuments.flatMap(collectSpokenSentences)) {
    const voiceName = charactersById.get(spokenSentence.speakerId)?.voiceName;
    if (!voiceName) continue;
    speakerIdsByVoice.set(voiceName, (speakerIdsByVoice.get(voiceName) ?? new Set()).add(spokenSentence.speakerId));
  }
  return [...speakerIdsByVoice].filter(([, speakerIds]) => speakerIds.size > 1);
}

/**
 * Rule 2 of the voices (season 2): two characters never share a voice in the same episode, even with a
 * different pitch. A secondary voice may come back in another episode for somebody else.
 */
export function findSharedVoicesInEpisode(episodeLessons: readonly Lesson[], charactersById: ReadonlyMap<string, Character>): string[] {
  return speakerIdsBySharedVoice(episodeLessons, charactersById).map(
    ([voiceName, speakerIds]) => `${[...speakerIds].join(' y ')} hablan en este episodio con la misma voz (${voiceName}): cambia una en characters.json`,
  );
}

/** Two people who speak in the same lesson must not sound alike (secondary voices are shared across episodes). */
export function findSharedVoicesInLesson(lesson: Lesson, charactersById: ReadonlyMap<string, Character>): string[] {
  const speakerIdsByVoice = new Map<string, Set<string>>();
  for (const spokenSentence of collectSpokenSentences(lesson)) {
    const voiceName = charactersById.get(spokenSentence.speakerId)?.voiceName;
    if (!voiceName) continue;
    speakerIdsByVoice.set(voiceName, (speakerIdsByVoice.get(voiceName) ?? new Set()).add(spokenSentence.speakerId));
  }
  return [...speakerIdsByVoice]
    .filter(([, speakerIds]) => speakerIds.size > 1)
    .map(([voiceName, speakerIds]) => `${[...speakerIds].join(' y ')} hablan en esta lección con la misma voz (${voiceName}): cambia una en characters.json`);
}

export function compileContent(contentRoot: string): ContentCompileResult {
  const diagnostics: ContentDiagnostic[] = [];
  const warnings: ContentDiagnostic[] = [];
  const characters = loadCharacters(contentRoot, diagnostics);
  const seasonSources = loadSeasons(contentRoot, diagnostics);
  const seasonEntryByEpisodeId = new Map(
    seasonSources.flatMap((season) => season.episodes.map((seasonEpisode) => [seasonEpisode.id, { seasonId: season.id, seasonEpisode }] as const)),
  );
  const charactersById = new Map(characters.map((character) => [character.id, character]));
  const episodesRoot = join(contentRoot, 'episodes');
  const episodeFolders = existsSync(episodesRoot) ? readdirSync(episodesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()) : [];
  const compiledEpisodes: CompiledEpisode[] = [];
  const compiledDraftEpisodes: CompiledEpisode[] = [];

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
    const seasonEntry = seasonEntryByEpisodeId.get(episodeSource.id);
    if (!seasonEntry) {
      if (seasonSources.length > 0) diagnostics.push({ filePath: episodeDisplayPath, line: 1, column: 1, message: `el episodio "${episodeSource.id}" no aparece en content/seasons.yaml` });
      continue;
    }
    if (seasonEntry.seasonEpisode.order !== episodeSource.order) {
      diagnostics.push({ filePath: episodeDisplayPath, line: 1, column: 1, message: `order ${episodeSource.order} no coincide con el ${seasonEntry.seasonEpisode.order} de seasons.yaml` });
    }

    const lessons: Lesson[] = [];
    episodeSource.lessonFiles.forEach((lessonFileName, lessonIndex) => {
      const lessonFilePath = join(episodeFolderPath, lessonFileName);
      const lessonDisplayPath = relative(dirname(contentRoot), lessonFilePath);
      if (!existsSync(lessonFilePath)) {
        episodeYaml.report(['lessonFiles', lessonIndex], `no existe el archivo de lección "${lessonFileName}"`);
        diagnostics.push(episodeYaml.diagnostics[episodeYaml.diagnostics.length - 1] as ContentDiagnostic);
        return;
      }
      const lessonResult = compileLessonSource(readFileSync(lessonFilePath, 'utf8'), { filePath: lessonDisplayPath, episodeId: episodeSource.id, charactersById, markupStyle: episodeSource.markupStyle });
      diagnostics.push(...lessonResult.diagnostics);
      warnings.push(...lessonResult.warnings);
      if (!lessonResult.lesson) return;
      if (lessonResult.lesson.order !== lessonIndex + 1) {
        diagnostics.push({ filePath: lessonDisplayPath, line: 1, column: 1, message: `order ${lessonResult.lesson.order} no coincide con su posición ${lessonIndex + 1} en episode.yaml` });
      }
      if (lessons.some((lesson) => lesson.id === lessonResult.lesson?.id)) {
        diagnostics.push({ filePath: lessonDisplayPath, line: 1, column: 1, message: `id de lección "${lessonResult.lesson.id}" repetido` });
      }
      for (const message of findSharedVoicesInLesson(lessonResult.lesson, charactersById)) diagnostics.push({ filePath: lessonDisplayPath, line: 1, column: 1, message });
      lessons.push(lessonResult.lesson);
    });

    for (const message of findSharedVoicesInEpisode(lessons, charactersById)) diagnostics.push({ filePath: episodeDisplayPath, line: 1, column: 1, message });
    const episodeExtras = compileEpisodeExtras(episodeYaml, episodeSource, charactersById);
    diagnostics.push(...episodeYaml.diagnostics.filter((diagnostic) => !diagnostics.includes(diagnostic)));
    if (!episodeExtras) continue;

    const episode = episodeSchema.parse({
      schemaVersion: CONTENT_SCHEMA_VERSION,
      id: episodeSource.id,
      order: episodeSource.order,
      titleFrench: episodeSource.titleFrench,
      titleGerman: episodeSource.titleGerman,
      seasonId: seasonEntry.seasonId,
      level: seasonEntry.seasonEpisode.level,
      status: episodeSource.status,
      isWarmUp: episodeSource.isWarmUp,
      markupStyle: episodeSource.markupStyle,
      lessonIds: lessons.map((lesson) => lesson.id),
      closingCanDoGerman: episodeSource.closingCanDoGerman,
      ...(episodeSource.nextEpisodeTeaserGerman ? { nextEpisodeTeaserGerman: episodeSource.nextEpisodeTeaserGerman } : {}),
      aiPractice: episodeSource.aiPractice,
      ...episodeExtras,
      characters,
    });
    (episode.status === 'published' ? compiledEpisodes : compiledDraftEpisodes).push({ episode, lessons });
  }

  if (episodeFolders.length === 0) diagnostics.push({ filePath: relative(dirname(contentRoot), episodesRoot), line: 1, column: 1, message: 'no hay episodios' });

  const placementTest = loadPlacementTest(contentRoot, characters, diagnostics, warnings);

  const collectAudioJobs = (audioSources: readonly (Lesson | Episode | PlacementTest)[]): Map<string, AudioJob> => {
    const audioJobsByPath = new Map<string, AudioJob>();
    for (const spokenSentence of audioSources.flatMap(collectSpokenSentences)) {
      const speaker = charactersById.get(spokenSentence.speakerId);
      if (!speaker) continue;
      const voiceName = speaker.voiceName;
      const audioRendering: AudioRendering = {
        ...(spokenSentence.spellOut ? { spellOut: true } : {}),
        ...(spokenSentence.audioEffect ? { audioEffect: spokenSentence.audioEffect } : {}),
        ...(speaker.voicePitch ? { voicePitch: speaker.voicePitch } : {}),
      };
      for (const speed of ['normal', 'slow', 'natural'] as const) {
        const audioPath = audioPathFor(spokenSentence.sentence.cleanText, voiceName, speed, audioRendering);
        // The voice never reads an emoji: it is only shown on screen.
        audioJobsByPath.set(audioPath, { path: audioPath, cleanText: speechTextOf(spokenSentence.sentence.cleanText), voiceName, speed, ...audioRendering });
      }
    }
    return audioJobsByPath;
  };
  const audioSourcesOf = (episodes: readonly CompiledEpisode[]): (Lesson | Episode)[] => episodes.flatMap(({ episode, lessons }) => [episode, ...lessons]);
  const audioJobsByPath = collectAudioJobs([...audioSourcesOf(compiledEpisodes), ...(placementTest ? [placementTest] : [])]);
  // A sentence a published episode also uses is published audio, not draft audio.
  const draftAudioJobs = [...collectAudioJobs(audioSourcesOf(compiledDraftEpisodes)).values()].filter(
    (draftAudioJob) => !audioJobsByPath.has(draftAudioJob.path),
  );

  const publishedEpisodeIds = new Set(compiledEpisodes.map(({ episode }) => episode.id));
  const seasons: Season[] = seasonSources.map((season) => ({
    id: season.id,
    order: season.order,
    titleGerman: season.titleGerman,
    episodes: season.episodes.map((seasonEpisode) => ({
      order: seasonEpisode.order,
      episodeId: seasonEpisode.id,
      titleFrench: seasonEpisode.titleFrench,
      titleGerman: seasonEpisode.titleGerman,
      level: seasonEpisode.level,
      isPublished: publishedEpisodeIds.has(seasonEpisode.id),
    })),
  }));

  return {
    episodes: compiledEpisodes,
    draftEpisodes: compiledDraftEpisodes,
    seasons,
    placementTest,
    characters,
    audioJobs: [...audioJobsByPath.values()],
    draftAudioJobs,
    diagnostics,
    warnings,
  };
}
