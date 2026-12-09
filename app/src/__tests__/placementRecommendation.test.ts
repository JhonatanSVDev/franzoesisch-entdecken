import type { CefrLevel, PlacementItem, SeasonEpisode } from '@franzoesisch/content-schema';
import {
  isLevelPassed,
  isWarmUpOffered,
  outcomeOfSpeakingResult,
  recommendStartingPoint,
  selectPlacementItems,
  type PlacementAnswer,
  type PlacementItemOutcome,
} from '../placement/placementRecommendation';

const SEASON_EPISODES: SeasonEpisode[] = [
  { order: 2, episodeId: 'ep02', titleFrench: 'Un samedi au marché', titleGerman: 'Ein Samstag auf dem Markt', level: 'A2+', isPublished: true },
  { order: 1, episodeId: 'ep01', titleFrench: 'Bonjour, Lyon !', titleGerman: 'Hallo, Lyon!', level: 'A2', isPublished: true },
  { order: 9, episodeId: 'ep09', titleFrench: 'Une journée à Annecy', titleGerman: 'Ein Tag in Annecy', level: 'B1', isPublished: false },
];

/** Three answers per level, written as e.g. "++-" (+ solved, - not solved, s skipped). */
function answersFor(pattern: Record<CefrLevel, string>): PlacementAnswer[] {
  const outcomeBySymbol: Record<string, PlacementItemOutcome> = { '+': 'solved', '-': 'notSolved', s: 'skipped' };
  return (Object.entries(pattern) as [CefrLevel, string][]).flatMap(([level, symbols]) =>
    [...symbols].map((symbol, itemIndex) => ({ itemId: `${level}-${itemIndex}`, level, outcome: outcomeBySymbol[symbol] ?? 'notSolved' })),
  );
}

describe('level test: passing a level', () => {
  it('needs two of three items', () => {
    expect(isLevelPassed(answersFor({ A2: '++-', 'A2+': '', B1: '' }), 'A2')).toBe(true);
    expect(isLevelPassed(answersFor({ A2: '+--', 'A2+': '', B1: '' }), 'A2')).toBe(false);
  });

  it('does not count skipped (offline) items: then both remaining items are needed', () => {
    expect(isLevelPassed(answersFor({ A2: '', 'A2+': '++s', B1: '' }), 'A2+')).toBe(true);
    expect(isLevelPassed(answersFor({ A2: '', 'A2+': '+-s', B1: '' }), 'A2+')).toBe(false);
    expect(isLevelPassed(answersFor({ A2: '', 'A2+': 'sss', B1: '' }), 'A2+')).toBe(false);
  });
});

describe('level test: recommendation', () => {
  it('B1 and A2+ → Episode 2, Herausfordernd', () => {
    expect(recommendStartingPoint(answersFor({ A2: '+++', 'A2+': '+++', B1: '++-' }), SEASON_EPISODES)).toEqual({
      estimatedLevel: 'B1',
      recommendedEpisodeId: 'ep02',
      difficultyMode: 'challenging',
      isRecommendedEpisodeComingSoon: false,
      passedLevels: ['A2', 'A2+', 'B1'],
    });
  });

  it('A2+ only (or B1 without A2+) → Episode 2, Normal', () => {
    expect(recommendStartingPoint(answersFor({ A2: '+++', 'A2+': '++-', B1: '+--' }), SEASON_EPISODES)).toMatchObject({
      estimatedLevel: 'A2+',
      recommendedEpisodeId: 'ep02',
      difficultyMode: 'normal',
    });
    expect(recommendStartingPoint(answersFor({ A2: '+++', 'A2+': '+--', B1: '++-' }), SEASON_EPISODES)).toMatchObject({ estimatedLevel: 'A2+', difficultyMode: 'normal' });
  });

  it('A2 only → Episode 1, Normal; nothing → Episode 1, Entspannt', () => {
    expect(recommendStartingPoint(answersFor({ A2: '++-', 'A2+': '+--', B1: '---' }), SEASON_EPISODES)).toMatchObject({
      estimatedLevel: 'A2',
      recommendedEpisodeId: 'ep01',
      difficultyMode: 'normal',
    });
    expect(recommendStartingPoint(answersFor({ A2: '+--', 'A2+': '---', B1: '---' }), SEASON_EPISODES)).toMatchObject({
      estimatedLevel: 'A1-A2',
      recommendedEpisodeId: 'ep01',
      difficultyMode: 'relaxed',
    });
  });

  it('says when the recommended episode is still coming soon', () => {
    const unpublishedEpisodeTwo = SEASON_EPISODES.map((seasonEpisode) => (seasonEpisode.episodeId === 'ep02' ? { ...seasonEpisode, isPublished: false } : seasonEpisode));
    expect(recommendStartingPoint(answersFor({ A2: '+++', 'A2+': '+++', B1: '---' }), unpublishedEpisodeTwo).isRecommendedEpisodeComingSoon).toBe(true);
  });

  it('offers Episode 1 as warm-up without a result and from A2+ on', () => {
    expect([isWarmUpOffered(''), isWarmUpOffered('A1-A2'), isWarmUpOffered('A2'), isWarmUpOffered('A2+'), isWarmUpOffered('B1')]).toEqual([true, false, false, true, true]);
  });
});

describe('level test: items and speaking results', () => {
  const items = [
    { type: 'luecke', id: 'placement/a', level: 'A2' },
    { type: 'sprechen', id: 'placement/b', level: 'A2+' },
    { type: 'hoeren', id: 'placement/c', level: 'B1' },
  ] as unknown as PlacementItem[];

  it('leaves the spoken items out when offline', () => {
    expect(selectPlacementItems(items, true).map((item) => item.id)).toEqual(['placement/a', 'placement/b', 'placement/c']);
    expect(selectPlacementItems(items, false).map((item) => item.id)).toEqual(['placement/a', 'placement/c']);
  });

  it('counts Perfekt and Fast perfekt as solved', () => {
    expect(['perfekt', 'fast', 'nochmalZusammen', 'enoughWords', null].map(outcomeOfSpeakingResult)).toEqual(['solved', 'solved', 'notSolved', 'skipped', 'skipped']);
  });
});
