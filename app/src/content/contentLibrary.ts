/**
 * The activated content, loaded into memory: episodes with their lessons, and a way to find the
 * stored file behind a published path (audio, images).
 *
 * Draft episodes (PRD v7.1 7.2) only exist in the development build: they come from the local draft
 * server (draftContent.ts) and are merged in with mergeDraftEpisodes. A draft that somehow arrived
 * with the published content is dropped unless drafts are included, so the release APK never shows one.
 */
import { episodeSchema, lessonSchema, placementTestSchema, type ContentManifest, type Episode, type EpisodeStatus, type Lesson, type PlacementTest } from '@franzoesisch/content-schema';
import { storedFileNameFor } from './contentSync';

export interface LoadedEpisode {
  episode: Episode;
  /** In the order of episode.lessonIds. */
  lessons: Lesson[];
}

export interface ContentLibrary {
  contentVersion: string;
  manifest: ContentManifest;
  episodes: LoadedEpisode[];
  /** «Wo stehst du?»; null when the published content has none. */
  placementTest: PlacementTest | null;
  /** Stored file name for a published path, or null if it is not part of the content. */
  storedFileNameForPath(relativePath: string): string | null;
  /** file:// URIs of the draft files (development build only); empty without drafts. */
  draftFileUriByPath: ReadonlyMap<string, string>;
  findLesson(lessonId: string): { lesson: Lesson; episode: Episode } | null;
}

export interface ContentLibraryOptions {
  /** True only in the development build (__DEV__): draft episodes are playable there. */
  includeDraftEpisodes: boolean;
}

/** PRD v7.1 7.2: drafts are visible and playable only in the development build. */
export function isEpisodeStatusVisible(episodeStatus: EpisodeStatus, includeDraftEpisodes: boolean): boolean {
  return episodeStatus === 'published' || includeDraftEpisodes;
}

interface ContentLibraryParts {
  contentVersion: string;
  manifest: ContentManifest;
  episodes: LoadedEpisode[];
  placementTest: PlacementTest | null;
  storedFileNameByPath: ReadonlyMap<string, string>;
  draftFileUriByPath: ReadonlyMap<string, string>;
}

function createContentLibrary(parts: ContentLibraryParts): ContentLibrary {
  const sortedEpisodes = [...parts.episodes].sort((firstEpisode, secondEpisode) => firstEpisode.episode.order - secondEpisode.episode.order);
  return {
    contentVersion: parts.contentVersion,
    manifest: parts.manifest,
    episodes: sortedEpisodes,
    placementTest: parts.placementTest,
    storedFileNameForPath: (relativePath) => parts.storedFileNameByPath.get(relativePath) ?? null,
    draftFileUriByPath: parts.draftFileUriByPath,
    findLesson: (lessonId) => {
      for (const loadedEpisode of sortedEpisodes) {
        const lesson = loadedEpisode.lessons.find((candidateLesson) => candidateLesson.id === lessonId);
        if (lesson) return { lesson, episode: loadedEpisode.episode };
      }
      return null;
    },
  };
}

/** Parses an episode and its lessons; the lessons come back in the order of episode.lessonIds. */
export async function readLoadedEpisode(
  episodeEntry: ContentManifest['episodes'][number],
  readJsonAtPath: (relativePath: string) => Promise<unknown>,
): Promise<LoadedEpisode> {
  const episode = episodeSchema.parse(await readJsonAtPath(episodeEntry.file));
  const lessonsById = new Map<string, Lesson>();
  for (const lessonFile of episodeEntry.lessonFiles) {
    const lesson = lessonSchema.parse(await readJsonAtPath(lessonFile));
    lessonsById.set(lesson.id, lesson);
  }
  const orderedLessons = episode.lessonIds.map((lessonId) => lessonsById.get(lessonId)).filter((lesson): lesson is Lesson => Boolean(lesson));
  return { episode, lessons: orderedLessons };
}

export async function loadContentLibrary(
  manifest: ContentManifest,
  readStoredFileText: (storedFileName: string) => Promise<string>,
  libraryOptions: ContentLibraryOptions,
): Promise<ContentLibrary> {
  const storedFileNameByPath = new Map(manifest.assets.map((asset) => [asset.path, storedFileNameFor(asset)]));
  const readJsonAtPath = async (relativePath: string): Promise<unknown> => {
    const storedFileName = storedFileNameByPath.get(relativePath);
    if (!storedFileName) throw new Error(`${relativePath} fehlt im Manifest`);
    return JSON.parse(await readStoredFileText(storedFileName));
  };

  const loadedEpisodes: LoadedEpisode[] = [];
  for (const episodeEntry of manifest.episodes) {
    const loadedEpisode = await readLoadedEpisode(episodeEntry, readJsonAtPath);
    if (isEpisodeStatusVisible(loadedEpisode.episode.status, libraryOptions.includeDraftEpisodes)) loadedEpisodes.push(loadedEpisode);
  }
  const placementTest = manifest.placementFile ? placementTestSchema.parse(await readJsonAtPath(manifest.placementFile)) : null;

  return createContentLibrary({
    contentVersion: manifest.contentVersion,
    manifest,
    episodes: loadedEpisodes,
    placementTest,
    storedFileNameByPath,
    draftFileUriByPath: new Map(),
  });
}

/** Draft episodes for the development build, with the file:// URI of each of their files. */
export interface DraftContent {
  episodes: LoadedEpisode[];
  fileUriByPath: ReadonlyMap<string, string>;
}

/**
 * Adds the draft episodes to the published library. A published episode always wins over a draft
 * with the same id; only status "draft" episodes are added, and only when drafts are included.
 */
export function mergeDraftEpisodes(library: ContentLibrary, draftContent: DraftContent | null, libraryOptions: ContentLibraryOptions): ContentLibrary {
  if (!draftContent || !libraryOptions.includeDraftEpisodes) return library;
  const publishedEpisodeIds = new Set(library.episodes.map((loadedEpisode) => loadedEpisode.episode.id));
  const addedDraftEpisodes = draftContent.episodes.filter(
    (draftEpisode) => draftEpisode.episode.status === 'draft' && !publishedEpisodeIds.has(draftEpisode.episode.id),
  );
  if (addedDraftEpisodes.length === 0) return library;
  const storedFileNameByPath = new Map(library.manifest.assets.map((asset) => [asset.path, storedFileNameFor(asset)]));
  return createContentLibrary({
    contentVersion: library.contentVersion,
    manifest: library.manifest,
    episodes: [...library.episodes, ...addedDraftEpisodes],
    placementTest: library.placementTest,
    storedFileNameByPath,
    draftFileUriByPath: draftContent.fileUriByPath,
  });
}

/** file:// URI of a content path: published files first, then draft files (development build). */
export function contentFileUriFor(library: ContentLibrary, relativePath: string, storedFileUri: (storedFileName: string) => string): string | null {
  const storedFileName = library.storedFileNameForPath(relativePath);
  if (storedFileName) return storedFileUri(storedFileName);
  return library.draftFileUriByPath.get(relativePath) ?? null;
}
