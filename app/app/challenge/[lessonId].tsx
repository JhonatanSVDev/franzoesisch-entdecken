/**
 * «Das kann ich schon» (PRD 3.3): three short items. All solved without help → the lesson counts
 * as done ("skipped") and the learner goes on; otherwise a friendly offer to do the lesson.
 */
import type { ChallengeItem } from '@franzoesisch/content-schema';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text } from '../../src/ui/AppText';
import { stopAllPlayback } from '../../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../../src/content/ContentContext';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { germanTexts } from '../../src/i18n/de';
import { describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { isChallengePassed } from '../../src/lesson/lessonSteps';
import { MiniGameView } from '../../src/miniGames/MiniGameView';
import { PracticeContextProvider } from '../../src/practice/PracticeContext';
import { SprechenChallengeItem } from '../../src/practice/components/SprechenChallengeItem';
import { ActionButton } from '../../src/ui/ActionButton';
import { BodyText, Heading, Screen } from '../../src/ui/Screen';
import { useAppColors } from '../../src/ui/ThemeContext';

const text = germanTexts.lesson;

function ChallengeItemView({ challengeItem, onFinished }: { challengeItem: ChallengeItem; onFinished: (solvedWithoutHelp: boolean) => void }) {
  if (challengeItem.type === 'sprechen') return <SprechenChallengeItem key={challengeItem.id} challengeItem={challengeItem} onFinished={onFinished} />;
  return <MiniGameView key={challengeItem.id} game={challengeItem} onFinished={onFinished} showTitle={false} />;
}

/** The content stays as it was when the screen opened (no changes mid-session after a background update). */
export default function ChallengeScreen() {
  return (
    <ContentSnapshotProvider>
      <ChallengeScreenContent />
    </ContentSnapshotProvider>
  );
}

function ChallengeScreenContent() {
  const appColors = useAppColors();
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId, recordLessonFinished } = useLessonProgress();
  const foundLesson = useMemo(() => contentLibrary.findLesson(lessonId ?? ''), [contentLibrary, lessonId]);
  const challengeItems = useMemo(() => foundLesson?.lesson.canDoChallenge ?? [], [foundLesson]);
  const [itemIndex, setItemIndex] = useState(0);
  const [itemResults, setItemResults] = useState<boolean[]>([]);
  const [isFinished, setIsFinished] = useState(false);
  const [hasJustCompletedEpisode, setHasJustCompletedEpisode] = useState(false);

  useEffect(() => () => stopAllPlayback(), []);
  useEffect(() => stopAllPlayback(), [itemIndex]);

  if (!foundLesson) {
    return (
      <Screen>
        <BodyText>{germanTexts.content.missingLesson}</BodyText>
      </Screen>
    );
  }
  const currentItem = challengeItems[itemIndex];
  const isCurrentItemAnswered = itemResults.length > itemIndex;
  const isPassed = isChallengePassed(itemResults, challengeItems.length);
  const openLesson = () => router.replace({ pathname: '/lesson/[lessonId]', params: { lessonId: foundLesson.lesson.id } });

  async function goToNextItem() {
    if (itemIndex < challengeItems.length - 1) {
      setItemIndex((currentIndex) => currentIndex + 1);
      return;
    }
    if (isChallengePassed(itemResults, challengeItems.length) && foundLesson) {
      const { lesson, episode } = foundLesson;
      const wasEpisodeComplete = describeEpisodeCompletion(episode.lessonIds, progressByLessonId).isComplete;
      await recordLessonFinished(lesson, 'skipped', null);
      setHasJustCompletedEpisode(!wasEpisodeComplete && describeEpisodeCompletion(episode.lessonIds, progressByLessonId, lesson.id).isComplete);
    }
    setIsFinished(true);
  }

  if (isFinished) {
    return (
      <Screen
        footer={
          isPassed && hasJustCompletedEpisode && foundLesson ? (
            <ActionButton
              buttonSize="big"
              buttonLabel={germanTexts.episodeClosing.showClosingButton} iconName="trophy"
              onPress={() => router.replace({ pathname: '/episode-closing/[episodeId]', params: { episodeId: foundLesson.episode.id } })}
            />
          ) : isPassed ? (
            <ActionButton buttonSize="big" buttonLabel={text.backToHome} iconName="home" onPress={() => router.back()} />
          ) : (
            <ActionButton buttonSize="big" buttonLabel={text.startLessonNow} iconName="play" onPress={openLesson} />
          )
        }
      >
        <Heading>{isPassed ? text.challengePassedTitle : text.challengeNotPassedTitle}</Heading>
        <BodyText>{isPassed ? text.challengePassedMessage : text.challengeNotPassedMessage}</BodyText>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <ActionButton
          buttonSize="big"
          buttonLabel={text.continueButton} iconName="arrow-forward"
          isDisabled={!isCurrentItemAnswered}
          onPress={() => void goToNextItem()}
        />
      }
    >
      <Text style={{ fontSize: 18, color: appColors.mutedText }}>{text.challengeItemCounter(itemIndex + 1, challengeItems.length)}</Text>
      {currentItem ? (
        <PracticeContextProvider practiceContext="challenge">
          <ChallengeItemView
            challengeItem={currentItem}
            onFinished={(solvedWithoutHelp) =>
              setItemResults((previousResults) => (previousResults.length > itemIndex ? previousResults : [...previousResults, solvedWithoutHelp]))
            }
          />
        </PracticeContextProvider>
      ) : null}
      <DebugPanel location="practice" extraLines={[`challenge ${foundLesson.lesson.id} · results ${JSON.stringify(itemResults)}`]} />
    </Screen>
  );
}
