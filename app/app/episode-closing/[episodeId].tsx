/**
 * Episode closing screen (PRD 4.6): «Du kannst jetzt: …» from the content, what was done, and what
 * comes next (daily review, free speaking with an AI). Reached after the last lesson of the episode
 * and from the home screen. The last episode of a season adds an epilogue document and the
 * season finale.
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useContentLibrary } from '../../src/content/ContentContext';
import { germanTexts } from '../../src/i18n/de';
import { canDoListText, describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { SeasonFinaleCelebration } from '../../src/episode/components/SeasonFinaleCelebration';
import { ReadingDocumentView } from '../../src/lesson/components/ReadingDocumentView';
import { ActionButton } from '../../src/ui/ActionButton';
import { Text } from '../../src/ui/AppText';
import { AppIcon } from '../../src/ui/AppIcon';
import { BodyText, Card, Eyebrow, Heading, HeroCard, Screen, SectionHeader } from '../../src/ui/Screen';
import { createThemedStyles, useAppColors } from '../../src/ui/ThemeContext';

const text = germanTexts.episodeClosing;
export default function EpisodeClosingScreen() {
  const closingStyles = useClosingStyles();
  const appColors = useAppColors();
  const { episodeId } = useLocalSearchParams<{ episodeId: string }>();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const loadedEpisode = contentLibrary.episodes.find(({ episode }) => episode.id === episodeId);

  if (!loadedEpisode) {
    return (
      <Screen>
        <BodyText>{text.missingEpisode}</BodyText>
      </Screen>
    );
  }
  const { episode } = loadedEpisode;
  const completion = describeEpisodeCompletion(episode.lessonIds, progressByLessonId);

  if (!completion.isComplete) {
    return (
      <Screen footer={<ActionButton buttonSize="big" buttonLabel={text.backToHome} iconName="home" onPress={() => router.dismissTo('/')} />}>
        <Stack.Screen options={{ title: text.screenTitle }} />
        <BodyText>{text.notCompleteYet(completion.finishedLessonCount, completion.lessonCount)}</BodyText>
      </Screen>
    );
  }

  return (
    <Screen footer={<ActionButton buttonSize="big" buttonLabel={text.backToHome} iconName="home" onPress={() => router.dismissTo('/')} />}>
      <Stack.Screen options={{ title: text.screenTitle }} />
      <HeroCard>
        <View style={closingStyles.header}>
          <AppIcon iconName="trophy" iconSize={64} iconColor={appColors.primary} />
          <Eyebrow iconName="flag">{episode.titleFrench}</Eyebrow>
          <Heading>{text.title(episode.order)}</Heading>
        </View>
        <BodyText>{text.congratulation}</BodyText>
      </HeroCard>

      {episode.epilogue ? (
        <Card>
          <SectionHeader iconName="mail-open-outline">{text.epilogueTitle}</SectionHeader>
          <ReadingDocumentView readingDocument={episode.epilogue} />
          {(episode.additionalEpilogueDocuments ?? []).map((epilogueDocument, documentIndex) => (
            <ReadingDocumentView key={documentIndex} readingDocument={epilogueDocument} />
          ))}
        </Card>
      ) : null}

      {episode.seasonFinaleGerman ? (
        <HeroCard>
          <SeasonFinaleCelebration />
          <View style={closingStyles.header}>
            <AppIcon iconName="star" iconSize={56} iconColor={appColors.primary} />
            <Heading>{text.seasonFinaleTitle}</Heading>
          </View>
          <BodyText>{episode.seasonFinaleGerman}</BodyText>
        </HeroCard>
      ) : null}

      <Card>
        <SectionHeader iconName="ribbon">{text.canDoTitle}</SectionHeader>
        <Text style={closingStyles.canDo}>{canDoListText(episode.closingCanDoGerman)}</Text>
      </Card>

      {episode.nextEpisodeTeaserGerman ? (
        <Card>
          <SectionHeader iconName="arrow-forward-circle-outline">{text.nextEpisodeTitle}</SectionHeader>
          <BodyText>{episode.nextEpisodeTeaserGerman}</BodyText>
        </Card>
      ) : null}

      <Card>
        <SectionHeader iconName="map">{text.nextStepsTitle}</SectionHeader>
        <BodyText>{text.nextStepsReview}</BodyText>
        <ActionButton buttonLabel={text.reviewButton} iconName="repeat" onPress={() => router.dismissTo('/review')} />
        <BodyText>{text.nextStepsAiPractice}</BodyText>
        <ActionButton buttonLabel={text.aiPracticeButton} iconName="sparkles" onPress={() => router.push({ pathname: '/ai-practice', params: { episodeId: episode.id } })} />
      </Card>
    </Screen>
  );
}

const useClosingStyles = createThemedStyles((appColors) => ({
  header: { alignItems: 'center', gap: 10, paddingVertical: 6 },
  canDo: { fontSize: 20, lineHeight: 30, color: appColors.text },
}));
