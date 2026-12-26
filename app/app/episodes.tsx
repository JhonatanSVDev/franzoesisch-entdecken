/** «Alle Episoden»: one season at a time, opened at the season she is in. */
import { useMemo, useState } from 'react';
import { useContentLibrary } from '../src/content/ContentContext';
import { SeasonEpisodeRow } from '../src/episode/components/SeasonEpisodeRow';
import { SeasonPicker } from '../src/episode/components/SeasonPicker';
import { buildSeasonOverviews, findSeasonOfEpisode, selectCurrentEpisodeId } from '../src/episode/seasonOverview';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { useSettings } from '../src/settings/SettingsContext';
import { Card, Heading, Screen } from '../src/ui/Screen';

const text = germanTexts.home;

export default function EpisodesScreen() {
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const { appSettings } = useSettings();
  const seasonOverviews = useMemo(
    () => buildSeasonOverviews(contentLibrary.manifest.seasons, contentLibrary.episodes, progressByLessonId),
    [contentLibrary, progressByLessonId],
  );
  const currentEpisodeId = selectCurrentEpisodeId(seasonOverviews, appSettings.startEpisodeId || null);
  const [chosenSeasonId, setChosenSeasonId] = useState<string | null>(null);
  const shownSeason = seasonOverviews.find(({ season }) => season.id === chosenSeasonId) ?? findSeasonOfEpisode(seasonOverviews, currentEpisodeId);
  if (!shownSeason) return <Screen>{null}</Screen>;
  return (
    <Screen>
      <SeasonPicker seasons={seasonOverviews.map(({ season }) => season)} chosenSeasonId={shownSeason.season.id} onChoose={setChosenSeasonId} />
      <Heading>{text.seasonTitle(shownSeason.season.order, shownSeason.season.titleGerman)}</Heading>
      <Card>
        {shownSeason.episodes.map((episodeOverview) => (
          <SeasonEpisodeRow
            key={episodeOverview.seasonEpisode.episodeId}
            episodeOverview={episodeOverview}
            isCurrent={episodeOverview.seasonEpisode.episodeId === currentEpisodeId}
          />
        ))}
      </Card>
    </Screen>
  );
}
