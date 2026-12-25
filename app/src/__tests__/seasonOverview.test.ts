import type { Episode, Lesson, Season } from '@franzoesisch/content-schema';
import type { LoadedEpisode } from '../content/contentLibrary';
import { buildSeasonOverviews, collectWarmUpChallengeItems, findNextLesson, findSeasonOfEpisode, lessonsToMarkAsKnown, selectCurrentEpisodeId, type SeasonOverview } from '../episode/seasonOverview';

const SEASONS: Season[] = [
  {
    id: 's1',
    order: 1,
    titleGerman: 'Ankommen in Lyon',
    episodes: [
      { order: 2, episodeId: 'ep02', titleFrench: 'Un samedi au marché', titleGerman: 'Ein Samstag auf dem Markt', level: 'A2+', isPublished: true },
      { order: 1, episodeId: 'ep01', titleFrench: 'Bonjour, Lyon !', titleGerman: 'Hallo, Lyon!', level: 'A2', isPublished: true },
      { order: 3, episodeId: 'ep03', titleFrench: 'Un petit problème à la gare', titleGerman: 'Am Bahnhof', level: 'A2+', isPublished: false },
    ],
  },
];

function miniGame(gameId: string): Lesson['miniGame'] {
  return { type: 'zuordnen', id: gameId, instructionGerman: 'Ordne zu.', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] };
}

function lesson(lessonId: string, order: number, canDoChallenge: Lesson['canDoChallenge'] = []): Lesson {
  return { id: lessonId, order, miniGame: miniGame(`${lessonId}-game`), canDoChallenge } as unknown as Lesson;
}

function loadedEpisode(episodeId: string, lessonIds: string[], isWarmUp = false): LoadedEpisode {
  return {
    episode: { id: episodeId, lessonIds, isWarmUp } as unknown as Episode,
    lessons: lessonIds.map((lessonId, lessonIndex) => lesson(lessonId, lessonIndex + 1)),
  };
}

const LOADED_EPISODES = [loadedEpisode('ep01', ['ep01-l1', 'ep01-l2'], true), loadedEpisode('ep02', ['ep02-l1', 'ep02-l2'])];

describe('season overview', () => {
  it('orders the episodes and marks unpublished ones as coming soon', () => {
    const [seasonOverview] = buildSeasonOverviews(SEASONS, LOADED_EPISODES, new Map());
    expect(seasonOverview?.episodes.map((episodeOverview) => [episodeOverview.seasonEpisode.episodeId, episodeOverview.status, episodeOverview.isWarmUp])).toEqual([
      ['ep01', 'notStarted', true],
      ['ep02', 'notStarted', false],
      ['ep03', 'comingSoon', false],
    ]);
  });

  it('treats a published episode whose files are not on the phone yet as coming soon', () => {
    const [seasonOverview] = buildSeasonOverviews(SEASONS, LOADED_EPISODES.slice(0, 1), new Map());
    expect(seasonOverview?.episodes[1]?.status).toBe('comingSoon');
  });

  it('counts skipped lessons as finished and shows progress', () => {
    const progress = new Map([
      ['ep01-l1', { status: 'skipped' as const }],
      ['ep01-l2', { status: 'completed' as const }],
      ['ep02-l1', { status: 'inProgress' as const }],
    ]);
    const [seasonOverview] = buildSeasonOverviews(SEASONS, LOADED_EPISODES, progress);
    expect(seasonOverview?.episodes.map((episodeOverview) => episodeOverview.status)).toEqual(['completed', 'inProgress', 'comingSoon']);
    expect(seasonOverview?.episodes[1]).toMatchObject({ finishedLessonCount: 0, lessonCount: 2 });
  });
});

describe('current episode', () => {
  it('is the first unfinished published episode', () => {
    expect(selectCurrentEpisodeId(buildSeasonOverviews(SEASONS, LOADED_EPISODES, new Map()))).toBe('ep01');
    const warmUpDone = new Map([
      ['ep01-l1', { status: 'skipped' as const }],
      ['ep01-l2', { status: 'skipped' as const }],
    ]);
    expect(selectCurrentEpisodeId(buildSeasonOverviews(SEASONS, LOADED_EPISODES, warmUpDone))).toBe('ep02');
  });

  it('starts at the recommended episode (level test), and falls back to an earlier one when that is done', () => {
    const overviews = buildSeasonOverviews(SEASONS, LOADED_EPISODES, new Map());
    expect(selectCurrentEpisodeId(overviews, 'ep02')).toBe('ep02');
    const episodeTwoDone = new Map([
      ['ep02-l1', { status: 'completed' as const }],
      ['ep02-l2', { status: 'completed' as const }],
    ]);
    expect(selectCurrentEpisodeId(buildSeasonOverviews(SEASONS, LOADED_EPISODES, episodeTwoDone), 'ep02')).toBe('ep01');
  });

  it('is the last published episode when everything is done, and null without content', () => {
    const allDone = new Map(['ep01-l1', 'ep01-l2', 'ep02-l1', 'ep02-l2'].map((lessonId) => [lessonId, { status: 'completed' as const }]));
    expect(selectCurrentEpisodeId(buildSeasonOverviews(SEASONS, LOADED_EPISODES, allDone))).toBe('ep02');
    expect(selectCurrentEpisodeId(buildSeasonOverviews(SEASONS, [], new Map()))).toBeNull();
  });
});

describe('warm-up episode challenge', () => {
  it('uses the first lesson challenge plus the mini-game of every other lesson', () => {
    const challengeItem = miniGame('ep01-l1-challenge');
    const lessons = [lesson('ep01-l3', 3), lesson('ep01-l1', 1, [challengeItem]), lesson('ep01-l2', 2)];
    expect(collectWarmUpChallengeItems(lessons).map((item) => item.id)).toEqual(['ep01-l1-challenge', 'ep01-l2-game', 'ep01-l3-game']);
    expect(collectWarmUpChallengeItems([])).toEqual([]);
  });

  it('marks only the lessons that are not finished yet', () => {
    const lessons = [lesson('ep01-l1', 1), lesson('ep01-l2', 2), lesson('ep01-l3', 3)];
    const progress = new Map([
      ['ep01-l1', { status: 'completed' as const }],
      ['ep01-l2', { status: 'inProgress' as const }],
    ]);
    expect(lessonsToMarkAsKnown(lessons, progress).map((foundLesson) => foundLesson.id)).toEqual(['ep01-l2', 'ep01-l3']);
  });
});

describe('short home screen: one next lesson, one season at a time', () => {
  const lessons = [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }];

  it('offers the started lesson, then the first open one, and none when all are done', () => {
    expect(findNextLesson(lessons, new Map())?.id).toBe('l1');
    expect(findNextLesson(lessons, new Map([['l1', { status: 'completed' as const }]]))?.id).toBe('l2');
    expect(findNextLesson(lessons, new Map([['l3', { status: 'inProgress' as const }]]))?.id).toBe('l3');
    expect(findNextLesson(lessons, new Map(lessons.map(({ id }) => [id, { status: 'skipped' as const }])))).toBeNull();
  });

  it('opens the list at the season of the current episode', () => {
    const seasonOverviews = ['ep01', 'ep07'].map((episodeId, index) => ({ season: { id: `s${index + 1}` }, episodes: [{ seasonEpisode: { episodeId } }] })) as unknown as SeasonOverview[];
    expect(findSeasonOfEpisode(seasonOverviews, 'ep07')?.season.id).toBe('s2');
    expect(findSeasonOfEpisode(seasonOverviews, null)?.season.id).toBe('s1');
    expect(findSeasonOfEpisode([], null)).toBeUndefined();
  });
});
