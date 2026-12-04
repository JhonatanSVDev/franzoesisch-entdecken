/**
 * Episode closing screen (PRD 4.6): «Du kannst jetzt: …» from the content, what was done, and what
 * comes next (daily review, free speaking with an AI). Reached after the last lesson of the episode
 * and from the home screen.
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useContentLibrary } from '../../src/content/ContentContext';
import { germanTexts } from '../../src/i18n/de';
import { canDoListText, describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { ActionButton } from '../../src/ui/ActionButton';
import { Text } from '../../src/ui/AppText';
import { BodyText, Card, Heading, Screen } from '../../src/ui/Screen';
import { appColors } from '../../src/ui/theme';

const text = germanTexts.episodeClosing;
export default function EpisodeClosingScreen() {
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
      <Screen footer={<ActionButton buttonSize="big" buttonLabel={text.backToHome} onPress={() => router.dismissTo('/')} />}>
        <Stack.Screen options={{ title: text.screenTitle }} />
        <BodyText>{text.notCompleteYet(completion.finishedLessonCount, completion.lessonCount)}</BodyText>
      </Screen>
    );
  }

  return (
    <Screen footer={<ActionButton buttonSize="big" buttonLabel={text.backToHome} onPress={() => router.dismissTo('/')} />}>
      <Stack.Screen options={{ title: text.screenTitle }} />
      <View style={closingStyles.header} accessible accessibilityRole="header">
        <Text style={closingStyles.symbol} importantForAccessibility="no">
          ★
        </Text>
        <Heading>{text.title(episode.order)}</Heading>
        <Text style={closingStyles.episodeTitle} accessibilityLanguage="fr-FR">
          {episode.titleFrench}
        </Text>
      </View>
      <BodyText>{text.congratulation}</BodyText>

      <Card>
        <Text accessibilityRole="header" style={closingStyles.cardTitle}>
          {text.canDoTitle}
        </Text>
        <Text style={closingStyles.canDo}>{canDoListText(episode.closingCanDoGerman)}</Text>
      </Card>

      <Card>
        <Text accessibilityRole="header" style={closingStyles.cardTitle}>
          {text.nextStepsTitle}
        </Text>
        <BodyText>{text.nextStepsReview}</BodyText>
        <ActionButton buttonLabel={text.reviewButton} onPress={() => router.push('/review')} />
        <BodyText>{text.nextStepsAiPractice}</BodyText>
        <ActionButton buttonLabel={text.aiPracticeButton} onPress={() => router.push({ pathname: '/ai-practice', params: { episodeId: episode.id } })} />
      </Card>
    </Screen>
  );
}

const closingStyles = StyleSheet.create({
  header: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  symbol: { fontSize: 44, color: appColors.primary },
  episodeTitle: { fontSize: 20, color: appColors.mutedText, textAlign: 'center' },
  cardTitle: { fontSize: 20, fontWeight: '700', color: appColors.text },
  canDo: { fontSize: 20, lineHeight: 30, color: appColors.text },
});
