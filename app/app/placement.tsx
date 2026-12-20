/**
 * «Wo stehst du?» (PRD v7 3.3): optional level test, about 5 minutes, without a mark. Listening,
 * reading, one grammar gap per level and two spoken sentences (left out without internet). The result
 * is only a recommendation: she accepts it («So machen wir es») or starts wherever she wants.
 */
import type { PlacementItem, PlacementTest } from '@franzoesisch/content-schema';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isWorkerConfigured } from '../src/api/workerClient';
import { stopAllPlayback } from '../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { germanTexts } from '../src/i18n/de';
import { ComprehensionQuestions } from '../src/lesson/components/ComprehensionQuestions';
import { GapChoiceExercise } from '../src/lesson/components/GapChoiceExercise';
import { LesenExercise } from '../src/lesson/steps/LesenStep';
import { recordAppError } from '../src/persistence/errorLogRepository';
import { savePlacementResult } from '../src/persistence/placementRepository';
import {
  outcomeOfSpeakingResult,
  recommendStartingPoint,
  selectPlacementItems,
  type PlacementAnswer,
  type PlacementItemOutcome,
  type PlacementRecommendation,
} from '../src/placement/placementRecommendation';
import { PracticeContextProvider, SpeakingResultListenerProvider } from '../src/practice/PracticeContext';
import { SpeakingStep } from '../src/practice/components/SpeakingStep';
import { hasInternetConnection } from '../src/practice/useSpeechAttempt';
import { useSettings } from '../src/settings/SettingsContext';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { Text } from '../src/ui/AppText';
import { ListenButtons } from '../src/ui/ListenButtons';
import { BodyText, Card, Heading, HeroCard, NoticeText, Screen } from '../src/ui/Screen';
import { useAppColors } from '../src/ui/ThemeContext';

const text = germanTexts.placement;

export default function PlacementScreen() {
  return (
    <ContentSnapshotProvider>
      <PlacementScreenContent />
    </ContentSnapshotProvider>
  );
}

type PlacementPhase = { kind: 'intro'; isOnline: boolean | null } | { kind: 'items'; items: PlacementItem[] } | { kind: 'result'; recommendation: PlacementRecommendation };

function PlacementScreenContent() {
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { updateSetting } = useSettings();
  const placementTest = contentLibrary.placementTest;
  const [placementPhase, setPlacementPhase] = useState<PlacementPhase>({ kind: 'intro', isOnline: null });
  const [itemIndex, setItemIndex] = useState(0);
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const seasonEpisodes = useMemo(() => contentLibrary.manifest.seasons.flatMap((season) => season.episodes), [contentLibrary]);

  useEffect(() => {
    let isStillMounted = true;
    void hasInternetConnection().then((isConnected) => {
      if (isStillMounted) setPlacementPhase((currentPhase) => (currentPhase.kind === 'intro' ? { kind: 'intro', isOnline: isConnected && isWorkerConfigured() } : currentPhase));
    });
    return () => {
      isStillMounted = false;
    };
  }, []);
  useEffect(() => () => stopAllPlayback(), []);
  useEffect(() => stopAllPlayback(), [itemIndex]);

  if (!placementTest) {
    return (
      <Screen>
        <BodyText>{germanTexts.content.missingLesson}</BodyText>
      </Screen>
    );
  }

  if (placementPhase.kind === 'intro') {
    return (
      <Screen
        footer={
          <ButtonRow>
            <ActionButton
              buttonLabel={text.declineButton}
              iconName="close"
              onPress={() => {
                updateSetting('placementOfferState', 'declined');
                router.back();
              }}
            />
            <ActionButton
              buttonSize="big"
              buttonLabel={text.startButton}
              iconName="play"
              isDisabled={placementPhase.isOnline === null}
              onPress={() => setPlacementPhase({ kind: 'items', items: selectPlacementItems(placementTest.items, placementPhase.isOnline === true) })}
            />
          </ButtonRow>
        }
      >
        <Heading>{text.title}</Heading>
        <BodyText>{text.intro}</BodyText>
        <BodyText>{text.introStopAnytime}</BodyText>
        {placementPhase.isOnline === false ? <NoticeText>{text.offlineNotice}</NoticeText> : null}
      </Screen>
    );
  }

  if (placementPhase.kind === 'result') {
    const { recommendation } = placementPhase;
    const recommendedEpisode = seasonEpisodes.find((seasonEpisode) => seasonEpisode.episodeId === recommendation.recommendedEpisodeId);
    const acceptRecommendation = () => {
      if (recommendation.recommendedEpisodeId) updateSetting('startEpisodeId', recommendation.recommendedEpisodeId);
      updateSetting('difficultyMode', recommendation.difficultyMode);
      updateSetting('difficultyRunsCountedAfter', new Date().toISOString());
      router.dismissTo('/');
    };
    const showsWarmUpNote = recommendation.estimatedLevel === 'A2+' || recommendation.estimatedLevel === 'B1';
    return (
      <Screen
        footer={
          <ButtonRow>
            <ActionButton buttonLabel={text.chooseMyselfButton} iconName="list" onPress={() => router.dismissTo('/')} />
            <ActionButton buttonSize="big" buttonLabel={text.acceptButton} iconName="checkmark" onPress={acceptRecommendation} />
          </ButtonRow>
        }
      >
        <Heading>{text.resultTitle}</Heading>
        <HeroCard>
          {recommendedEpisode ? <Text style={{ fontSize: 22, fontWeight: '700' }}>{text.recommendation(recommendedEpisode.order, recommendedEpisode.titleFrench)}</Text> : null}
          <BodyText>{text.recommendedDifficulty(germanTexts.difficulty.labels[recommendation.difficultyMode])}</BodyText>
        </HeroCard>
        {recommendation.isRecommendedEpisodeComingSoon ? <NoticeText>{text.comingSoonNote}</NoticeText> : null}
        {showsWarmUpNote && !recommendation.isRecommendedEpisodeComingSoon ? <BodyText>{text.warmUpNote}</BodyText> : null}
        <BodyText isMuted>{text.changeLaterNote}</BodyText>
        <DebugPanel location="practice" extraLines={[`placement ${recommendation.estimatedLevel} · passed ${recommendation.passedLevels.join(',')} · ${JSON.stringify(answers)}`]} />
      </Screen>
    );
  }

  const { items } = placementPhase;
  const currentItem = items[itemIndex];
  const currentAnswer = answers.find((answer) => answer.itemId === currentItem?.id);

  const recordOutcome = (item: PlacementItem, outcome: PlacementItemOutcome) =>
    setAnswers((previousAnswers) => (previousAnswers.some((answer) => answer.itemId === item.id) ? previousAnswers : [...previousAnswers, { itemId: item.id, level: item.level, outcome }]));

  async function finishTest(finalAnswers: PlacementAnswer[]) {
    const recommendation = recommendStartingPoint(finalAnswers, seasonEpisodes);
    setSaveFailed(false);
    try {
      await savePlacementResult(finalAnswers, recommendation);
    } catch (saveError) {
      recordAppError('placement', saveError);
      setSaveFailed(true);
      return;
    }
    updateSetting('learnerLevel', recommendation.estimatedLevel);
    updateSetting('placementOfferState', 'taken');
    setPlacementPhase({ kind: 'result', recommendation });
  }

  function goToNextItem(outcomeIfUnanswered: PlacementItemOutcome) {
    if (!currentItem) return;
    const finalAnswers = currentAnswer ? answers : [...answers, { itemId: currentItem.id, level: currentItem.level, outcome: outcomeIfUnanswered }];
    setAnswers(finalAnswers);
    if (itemIndex < items.length - 1) setItemIndex((previousIndex) => previousIndex + 1);
    else void finishTest(finalAnswers);
  }

  const isSpeakingItem = currentItem?.type === 'sprechen';
  return (
    <Screen
      footer={
        <ButtonRow>
          {currentAnswer ? null : (
            <ActionButton
              buttonLabel={isSpeakingItem ? text.skipSpeakingButton : text.dontKnowButton}
              iconName="play-skip-forward"
              onPress={() => goToNextItem(isSpeakingItem ? 'skipped' : 'notSolved')}
            />
          )}
          <ActionButton
            buttonSize="big"
            buttonLabel={itemIndex < items.length - 1 ? text.continueButton : text.finishButton}
            iconName="arrow-forward"
            isDisabled={!currentAnswer}
            onPress={() => goToNextItem('notSolved')}
          />
        </ButtonRow>
      }
    >
      <PlacementItemCounter itemNumber={itemIndex + 1} itemCount={items.length} />
      {saveFailed ? <NoticeText>{text.savingFailed}</NoticeText> : null}
      {currentItem ? (
        <PlacementItemView
          key={currentItem.id}
          item={currentItem}
          placementTest={placementTest}
          onOutcome={(outcome) => recordOutcome(currentItem, outcome)}
          onContinue={() => goToNextItem('skipped')}
        />
      ) : null}
      <DebugPanel location="practice" extraLines={[`placement ${currentItem?.id ?? '-'} (${currentItem?.level ?? '-'}) · ${JSON.stringify(answers)}`]} />
    </Screen>
  );
}

function PlacementItemCounter({ itemNumber, itemCount }: { itemNumber: number; itemCount: number }) {
  const appColors = useAppColors();
  return <Text style={{ fontSize: 18, color: appColors.mutedText }}>{text.itemCounter(itemNumber, itemCount)}</Text>;
}

/** The first answer counts; afterwards she may keep trying, as in the lessons. */
function PlacementItemView({
  item,
  placementTest,
  onOutcome,
  onContinue,
}: {
  item: PlacementItem;
  placementTest: PlacementTest;
  onOutcome: (outcome: PlacementItemOutcome) => void;
  onContinue: () => void;
}) {
  const [firstChoiceByQuestionId, setFirstChoiceByQuestionId] = useState<ReadonlyMap<string, boolean>>(new Map());
  const questionIds = item.type === 'lesen' ? item.lesen.questions.map((question) => question.id) : item.type === 'hoeren' ? [item.question.id] : [];
  const recordQuestionAnswer = (questionId: string, isFirstChoiceCorrect: boolean) => {
    const nextChoices = new Map(firstChoiceByQuestionId).set(questionId, isFirstChoiceCorrect);
    setFirstChoiceByQuestionId(nextChoices);
    if (questionIds.every((candidateId) => nextChoices.has(candidateId))) onOutcome([...nextChoices.values()].every(Boolean) ? 'solved' : 'notSolved');
  };
  const onSpeakingResult = useCallback((_exerciseId: string, resultType: string | null) => onOutcome(outcomeOfSpeakingResult(resultType)), [onOutcome]);

  switch (item.type) {
    case 'hoeren':
      return (
        <>
          <Card>
            <BodyText>{item.instructionGerman}</BodyText>
            <ListenButtons spokenSentence={item.spoken} normalLabel={text.listenButton} />
          </Card>
          <ComprehensionQuestions questions={[item.question]} wrongAnswerHint={germanTexts.lesson.listenAgainHint} onQuestionAnswered={recordQuestionAnswer} />
        </>
      );
    case 'lesen':
      return <LesenExercise lesen={item.lesen} onQuestionAnswered={recordQuestionAnswer} />;
    case 'luecke':
      return <GapChoiceExercise gapExercise={item.gap} onAnswered={(solvedWithoutHelp) => onOutcome(solvedWithoutHelp ? 'solved' : 'notSolved')} />;
    case 'sprechen':
      return (
        <PracticeContextProvider practiceContext="placement">
          <SpeakingResultListenerProvider onSpeakingResult={onSpeakingResult}>
            <SpeakingStep exercise={item.exercise} characters={placementTest.characters} onContinue={onContinue} />
          </SpeakingResultListenerProvider>
        </PracticeContextProvider>
      );
  }
}
