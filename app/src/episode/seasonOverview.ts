/**
 * Seasons on the home screen (PRD v7 3.1), pure logic: each episode's status, the episode to show
 * first, and the items of the warm-up episode's «Das kann ich schon».
 */
import type { ChallengeItem, Lesson, Season, SeasonEpisode } from '@franzoesisch/content-schema';
import type { LoadedEpisode } from '../content/contentLibrary';
import { describeEpisodeCompletion, type LessonFinishStatus } from './episodeClosing';

export type SeasonEpisodeStatus = 'comingSoon' | 'notStarted' | 'inProgress' | 'completed';

export interface SeasonEpisodeOverview {
  seasonEpisode: SeasonEpisode;
  status: SeasonEpisodeStatus;
  finishedLessonCount: number;
  lessonCount: number;
  isWarmUp: boolean;
  /** PRD v7.1 7.2: a draft episode (development build only), shown with «Entwurf». */
  isDraft: boolean;
}

export interface SeasonOverview {
  season: Season;
  episodes: SeasonEpisodeOverview[];
}

type ProgressByLessonId = ReadonlyMap<string, { status: LessonFinishStatus }>;

/**
 * An episode is playable when its lessons are on the phone and it is published in the season list —
 * or when it is a draft the content library let through (development build only, PRD v7.1 7.2).
 */
export function buildSeasonOverviews(
  seasons: readonly Season[],
  loadedEpisodes: readonly LoadedEpisode[],
  progressByLessonId: ProgressByLessonId,
): SeasonOverview[] {
  const loadedEpisodeById = new Map(loadedEpisodes.map((loadedEpisode) => [loadedEpisode.episode.id, loadedEpisode]));
  return [...seasons]
    .sort((firstSeason, secondSeason) => firstSeason.order - secondSeason.order)
    .map((season) => ({
      season,
      episodes: [...season.episodes]
        .sort((firstEpisode, secondEpisode) => firstEpisode.order - secondEpisode.order)
        .map((seasonEpisode) => {
          const candidateEpisode = loadedEpisodeById.get(seasonEpisode.episodeId);
          const isDraft = candidateEpisode?.episode.status === 'draft';
          const loadedEpisode = candidateEpisode && (isDraft || seasonEpisode.isPublished) ? candidateEpisode : undefined;
          if (!loadedEpisode) return { seasonEpisode, status: 'comingSoon', finishedLessonCount: 0, lessonCount: 0, isWarmUp: false, isDraft: false };
          const episodeCompletion = describeEpisodeCompletion(loadedEpisode.episode.lessonIds, progressByLessonId);
          const hasStarted = loadedEpisode.episode.lessonIds.some((lessonId) => progressByLessonId.has(lessonId));
          const status: SeasonEpisodeStatus = episodeCompletion.isComplete ? 'completed' : hasStarted ? 'inProgress' : 'notStarted';
          return {
            seasonEpisode,
            status,
            finishedLessonCount: episodeCompletion.finishedLessonCount,
            lessonCount: episodeCompletion.lessonCount,
            isWarmUp: loadedEpisode.episode.isWarmUp,
            isDraft,
          };
        }),
    }));
}

/**
 * The episode the home screen opens with: the first unfinished published episode, starting at the
 * recommended one (level test) when there is one; when everything is done, the last published one.
 */
export function selectCurrentEpisodeId(seasonOverviews: readonly SeasonOverview[], recommendedStartEpisodeId: string | null = null): string | null {
  const publishedEpisodes = seasonOverviews.flatMap((seasonOverview) => seasonOverview.episodes).filter((episodeOverview) => episodeOverview.status !== 'comingSoon');
  if (publishedEpisodes.length === 0) return null;
  const recommendedOrder = publishedEpisodes.find((episodeOverview) => episodeOverview.seasonEpisode.episodeId === recommendedStartEpisodeId)?.seasonEpisode.order ?? 0;
  const firstUnfinishedEpisode =
    publishedEpisodes.find((episodeOverview) => episodeOverview.status === 'inProgress' && episodeOverview.seasonEpisode.order >= recommendedOrder) ??
    publishedEpisodes.find((episodeOverview) => episodeOverview.status !== 'completed' && episodeOverview.seasonEpisode.order >= recommendedOrder) ??
    publishedEpisodes.find((episodeOverview) => episodeOverview.status !== 'completed');
  return (firstUnfinishedEpisode ?? publishedEpisodes.at(-1))?.seasonEpisode.episodeId ?? null;
}

/**
 * «Das kann ich schon» for a whole warm-up episode: the first lesson's challenge plus the mini-game
 * of every other lesson — only content that already exists, nothing invented.
 */
export function collectWarmUpChallengeItems(lessons: readonly Lesson[]): ChallengeItem[] {
  const [firstLesson, ...otherLessons] = [...lessons].sort((firstLesson, secondLesson) => firstLesson.order - secondLesson.order);
  if (!firstLesson) return [];
  return [...firstLesson.canDoChallenge, ...otherLessons.map((lesson): ChallengeItem => lesson.miniGame)];
}

/** Lessons that a passed warm-up challenge marks as done (finished ones keep their status). */
export function lessonsToMarkAsKnown(lessons: readonly Lesson[], progressByLessonId: ProgressByLessonId): Lesson[] {
  return lessons.filter((lesson) => {
    const lessonStatus = progressByLessonId.get(lesson.id)?.status;
    return lessonStatus !== 'completed' && lessonStatus !== 'skipped';
  });
}

/** The season that contains the episode; without one, the first season. */
export function findSeasonOfEpisode(seasonOverviews: readonly SeasonOverview[], episodeId: string | null): SeasonOverview | undefined {
  return seasonOverviews.find(({ episodes }) => episodes.some(({ seasonEpisode }) => seasonEpisode.episodeId === episodeId)) ?? seasonOverviews[0];
}

/** The lesson the home screen offers: the one she started, otherwise the first open one; null when all are done. */
export function findNextLesson<LessonItem extends Pick<Lesson, 'id'>>(lessons: readonly LessonItem[], progressByLessonId: ProgressByLessonId): LessonItem | null {
  const isFinished = (lesson: LessonItem) => {
    const lessonStatus = progressByLessonId.get(lesson.id)?.status;
    return lessonStatus === 'completed' || lessonStatus === 'skipped';
  };
  const openLessons = lessons.filter((lesson) => !isFinished(lesson));
  return openLessons.find((lesson) => progressByLessonId.has(lesson.id)) ?? openLessons[0] ?? null;
}
