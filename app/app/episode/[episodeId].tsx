/** One episode (from the season list on the home screen): its card and all its lessons. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useContentLibrary } from '../../src/content/ContentContext';
import { EpisodeHeroCard } from '../../src/episode/components/EpisodeHeroCard';
import { EpisodeLessonList } from '../../src/episode/components/EpisodeLessonList';
import { germanTexts } from '../../src/i18n/de';
import { BodyText, Heading, Screen } from '../../src/ui/Screen';

const text = germanTexts.episodeOverview;

export default function EpisodeOverviewScreen() {
  const { episodeId } = useLocalSearchParams<{ episodeId: string }>();
  const contentLibrary = useContentLibrary();
  const loadedEpisode = contentLibrary.episodes.find(({ episode }) => episode.id === episodeId);

  if (!loadedEpisode) {
    return (
      <Screen>
        <BodyText>{text.missingEpisode}</BodyText>
      </Screen>
    );
  }
  return (
    <Screen>
      <Stack.Screen options={{ title: germanTexts.home.episodeLabel(loadedEpisode.episode.order) }} />
      <EpisodeHeroCard episode={loadedEpisode.episode} />
      <Heading>{text.lessonsTitle}</Heading>
      <EpisodeLessonList lessons={loadedEpisode.lessons} />
    </Screen>
  );
}
