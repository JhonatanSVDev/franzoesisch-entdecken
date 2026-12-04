/**
 * The activated content, loaded into memory: episodes with their lessons, and a way to find the
 * stored file behind a published path (audio, images).
 */
import { episodeSchema, lessonSchema, type ContentManifest, type Episode, type Lesson } from '@franzoesisch/content-schema';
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
  /** Stored file name for a published path, or null if it is not part of the content. */
  storedFileNameForPath(relativePath: string): string | null;
  findLesson(lessonId: string): { lesson: Lesson; episode: Episode } | null;
}

export async function loadContentLibrary(
  manifest: ContentManifest,
  readStoredFileText: (storedFileName: string) => Promise<string>,
): Promise<ContentLibrary> {
  const storedFileNameByPath = new Map(manifest.assets.map((asset) => [asset.path, storedFileNameFor(asset)]));
  const readJsonAtPath = async (relativePath: string): Promise<unknown> => {
    const storedFileName = storedFileNameByPath.get(relativePath);
    if (!storedFileName) throw new Error(`${relativePath} fehlt im Manifest`);
    return JSON.parse(await readStoredFileText(storedFileName));
  };

  const loadedEpisodes: LoadedEpisode[] = [];
  for (const episodeEntry of manifest.episodes) {
    const episode = episodeSchema.parse(await readJsonAtPath(episodeEntry.file));
    const lessonsById = new Map<string, Lesson>();
    for (const lessonFile of episodeEntry.lessonFiles) {
      const lesson = lessonSchema.parse(await readJsonAtPath(lessonFile));
      lessonsById.set(lesson.id, lesson);
    }
    const orderedLessons = episode.lessonIds.map((lessonId) => lessonsById.get(lessonId)).filter((lesson): lesson is Lesson => Boolean(lesson));
    loadedEpisodes.push({ episode, lessons: orderedLessons });
  }
  loadedEpisodes.sort((firstEpisode, secondEpisode) => firstEpisode.episode.order - secondEpisode.episode.order);

  return {
    contentVersion: manifest.contentVersion,
    manifest,
    episodes: loadedEpisodes,
    storedFileNameForPath: (relativePath) => storedFileNameByPath.get(relativePath) ?? null,
    findLesson: (lessonId) => {
      for (const loadedEpisode of loadedEpisodes) {
        const lesson = loadedEpisode.lessons.find((candidateLesson) => candidateLesson.id === lessonId);
        if (lesson) return { lesson, episode: loadedEpisode.episode };
      }
      return null;
    },
  };
}
