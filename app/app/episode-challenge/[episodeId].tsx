/**
 * «Das kann ich schon» for the warm-up episode (PRD v7): the first lesson's challenge plus the
 * mini-game of every other lesson. All solved without help → every unfinished lesson counts as
 * done ("skipped", so its words enter the review in a higher box) and the episode is complete.
 */
import type { ChallengeItem } from '@franzoesisch/content-schema';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { stopAllPlayback } from '../../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../../src/content/ContentContext';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { collectWarmUpChallengeItems, lessonsToMarkAsKnown } from '../../src/episode/seasonOverview';
import { germanTexts } from '../../src/i18n/de';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { isChallengePassed } from '../../src/lesson/lessonSteps';
import { MiniGameView } from '../../src/miniGames/MiniGameView';
import { PracticeContextProvider } from '../../src/practice/PracticeContext';
import { SprechenChallengeItem } from '../../src/practice/components/SprechenChallengeItem';
import { recordAppError } from '../../src/persistence/errorLogRepository';
import { ActionButton } from '../../src/ui/ActionButton';
import { Text } from '../../src/ui/AppText';
import { BodyText, Heading, NoticeText, Screen } from '../../src/ui/Screen';
import { useAppColors } from '../../src/ui/ThemeContext';

const text = germanTexts.warmUpChallenge;

function ChallengeItemView({ challengeItem, onFinished }: { challengeItem: ChallengeItem; onFinished: (solvedWithoutHelp: boolean) => void }) {
  if (challengeItem.type === 'sprechen') return <SprechenChallengeItem key={challengeItem.id} challengeItem={challengeItem} onFinished={onFinished} />;
  return <MiniGameView key={challengeItem.id} game={challengeItem} onFinished={onFinished} showTitle={false} />;
}

export default function EpisodeChallengeScreen() {
  return (
    <ContentSnapshotProvider>
      <EpisodeChallengeContent />
    </ContentSnapshotProvider>
  );
}

type ChallengePhase = 'intro' | 'items' | 'saving' | 'finished';

function EpisodeChallengeContent() {
  const appColors = useAppColors();
  const { episodeId } = useLocalSearchParams<{ episodeId: string }>();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId, recordLessonFinished } = useLessonProgress();
  const loadedEpisode = contentLibrary.episodes.find(({ episode }) => episode.id === episodeId);
  const challengeItems = useMemo(() => collectWarmUpChallengeItems(loadedEpisode?.lessons ?? []), [loadedEpisode]);
  const [challengePhase, setChallengePhase] = useState<ChallengePhase>('intro');
  const [itemIndex, setItemIndex] = useState(0);
  const [itemResults, setItemResults] = useState<boolean[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => () => stopAllPlayback(), []);
  useEffect(() => stopAllPlayback(), [itemIndex]);

  if (!loadedEpisode || challengeItems.length === 0) {
    return (
      <Screen>
        <BodyText>{germanTexts.episodeOverview.missingEpisode}</BodyText>
      </Screen>
    );
  }
  const isPassed = isChallengePassed(itemResults, challengeItems.length);

  async function finishChallenge() {
    if (!loadedEpisode) return;
    if (isChallengePassed(itemResults, challengeItems.length)) {
      setChallengePhase('saving');
      setSaveFailed(false);
      try {
        for (const lesson of lessonsToMarkAsKnown(loadedEpisode.lessons, progressByLessonId)) await recordLessonFinished(lesson, 'skipped', null);
      } catch (saveError) {
        recordAppError('progress', saveError);
        setSaveFailed(true);
        setChallengePhase('items');
        return;
      }
    }
    setChallengePhase('finished');
  }

  function goToNextItem() {
    if (itemIndex < challengeItems.length - 1) setItemIndex((currentIndex) => currentIndex + 1);
    else void finishChallenge();
  }

  if (challengePhase === 'intro') {
    return (
      <Screen footer={<ActionButton buttonSize="big" buttonLabel={text.startButton} iconName="play" onPress={() => setChallengePhase('items')} />}>
        <Heading>{text.screenTitle}</Heading>
        <BodyText>{text.intro(challengeItems.length)}</BodyText>
      </Screen>
    );
  }

  if (challengePhase === 'finished') {
    return (
      <Screen
        footer={
          isPassed ? (
            <ActionButton buttonSize="big" buttonLabel={text.toNextEpisode} iconName="arrow-forward" onPress={() => router.dismissTo('/')} />
          ) : (
            <ActionButton
              buttonSize="big"
              buttonLabel={text.backToEpisode}
              iconName="list"
              onPress={() => router.replace({ pathname: '/episode/[episodeId]', params: { episodeId: loadedEpisode.episode.id } })}
            />
          )
        }
      >
        <Heading>{isPassed ? text.passedTitle : text.notPassedTitle}</Heading>
        <BodyText>{isPassed ? text.passedMessage : text.notPassedMessage}</BodyText>
      </Screen>
    );
  }

  const currentItem = challengeItems[itemIndex];
  const isCurrentItemAnswered = itemResults.length > itemIndex;
  return (
    <Screen
      footer={
        <ActionButton
          buttonSize="big"
          buttonLabel={germanTexts.lesson.continueButton}
          iconName="arrow-forward"
          isDisabled={!isCurrentItemAnswered || challengePhase === 'saving'}
          onPress={goToNextItem}
        />
      }
    >
      <Text style={{ fontSize: 18, color: appColors.mutedText }}>{germanTexts.lesson.challengeItemCounter(itemIndex + 1, challengeItems.length)}</Text>
      {saveFailed ? <NoticeText>{germanTexts.review.saveFailed}</NoticeText> : null}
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
      <DebugPanel location="practice" extraLines={[`warm-up ${loadedEpisode.episode.id} · results ${JSON.stringify(itemResults)}`]} />
    </Screen>
  );
}
