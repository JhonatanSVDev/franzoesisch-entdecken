/**
 * Daily review (PRD 5.1): a few cards from the finished lessons, varied exercise types, at most the
 * daily limit of the chosen pace. Every answer is saved at once, so leaving in the middle loses
 * nothing; the rest simply stays due.
 * «Noch eine Runde» (PRD v7 §4.12, ?extraRoundLessonId=…): a few quick cards right after a lesson,
 * starting at once; they do not change the Leitner plan.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { stopAllPlayback } from '../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { germanTexts } from '../src/i18n/de';
import { recordAppError } from '../src/persistence/errorLogRepository';
import { countReviewsOnDay, saveReviewResult } from '../src/persistence/reviewRepository';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { loadReviewItemsWithBackfill } from '../src/review/loadReviewItems';
import { DAILY_REVIEW_LIMIT_BY_PACE } from '../src/persistence/settingsRepository';
import { PracticeContextProvider } from '../src/practice/PracticeContext';
import { GapChoiceExercise } from '../src/lesson/components/GapChoiceExercise';
import { ChoiceReviewCard } from '../src/review/components/ChoiceReviewCard';
import { TypeWordReviewCard } from '../src/review/components/TypeWordReviewCard';
import { SpeakingReviewCard } from '../src/review/components/SpeakingReviewCard';
import { applyReviewOutcome, daysBetween, summarizeBoxes, type BoxOverview, type CalendarDay, type ReviewOutcome } from '../src/review/leitner';
import { buildChoicePools, collectReviewItems, type ChoicePools } from '../src/review/reviewContent';
import { EXTRA_ROUND_CARD_COUNT, outcomeOfChoice, planExtraRound, planReviewSession, type ReviewCard } from '../src/review/reviewSession';
import { todayFor, useSettings } from '../src/settings/SettingsContext';
import { usePracticeStreak } from '../src/streak/PracticeStreakContext';
import { ActionButton } from '../src/ui/ActionButton';
import { Text } from '../src/ui/AppText';
import { BodyText, Card, Heading, NoticeText, QuestionText, Screen } from '../src/ui/Screen';
import { createThemedStyles } from '../src/ui/ThemeContext';

const text = germanTexts.review;

type ReviewScreenState =
  | { phase: 'loading' }
  | {
      phase: 'overview';
      today: CalendarDay;
      reviewCards: ReviewCard[];
      boxOverview: BoxOverview[];
      totalItemCount: number;
      nextDueDay: CalendarDay | null;
      isDailyLimitReached: boolean;
    }
  | { phase: 'session'; today: CalendarDay; reviewCards: ReviewCard[]; cardIndex: number }
  | { phase: 'finished'; reviewedCount: number };

function describeDay(day: CalendarDay, today: CalendarDay): string {
  const [, monthText, dayText] = day.split('-');
  return text.relativeDay(daysBetween(today, day), Number(dayText), Number(monthText));
}

/** The content stays as it was when the screen opened (no changes mid-session after a background update). */
export default function ReviewScreen() {
  return (
    <ContentSnapshotProvider>
      <ReviewScreenContent />
    </ContentSnapshotProvider>
  );
}

function ReviewScreenContent() {
  const reviewStyles = useReviewStyles();
  const router = useRouter();
  const { extraRoundLessonId, closingEpisodeId } = useLocalSearchParams<{ extraRoundLessonId?: string; closingEpisodeId?: string }>();
  const isExtraRound = Boolean(extraRoundLessonId);
  const contentLibrary = useContentLibrary();
  const { appSettings, areSettingsLoaded } = useSettings();
  const { progressByLessonId } = useLessonProgress();
  const [screenState, setScreenState] = useState<ReviewScreenState>({ phase: 'loading' });
  const [currentOutcome, setCurrentOutcome] = useState<ReviewOutcome | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const reviewItemsById = useMemo(() => collectReviewItems(contentLibrary), [contentLibrary]);
  const choicePools = useMemo(() => buildChoicePools([...reviewItemsById.values()].map((locatedItem) => locatedItem.reviewItem)), [reviewItemsById]);
  const dailyLimit = DAILY_REVIEW_LIMIT_BY_PACE[appSettings.learningPace];

  useEffect(() => () => stopAllPlayback(), []);

  // Planned once when the screen opens (after the settings are read): a session never changes under the learner.
  const isPlanned = screenState.phase !== 'loading';
  useEffect(() => {
    if (!areSettingsLoaded || isPlanned) return;
    let isStillMounted = true;
    const today = todayFor(appSettings);
    void (async () => {
      try {
        const [itemStates, reviewsDoneToday] = await Promise.all([
          loadReviewItemsWithBackfill(contentLibrary.episodes.flatMap((loadedEpisode) => loadedEpisode.lessons), progressByLessonId, today),
          countReviewsOnDay(today),
        ]);
        if (extraRoundLessonId) {
          const extraCards = planExtraRound({
            itemStates,
            reviewItemsById,
            choicePools,
            lessonId: extraRoundLessonId,
            cardCount: EXTRA_ROUND_CARD_COUNT,
            randomNumber: Math.random,
          });
          if (!isStillMounted) return;
          setScreenState(extraCards.length > 0 ? { phase: 'session', today, reviewCards: extraCards, cardIndex: 0 } : { phase: 'finished', reviewedCount: 0 });
          return;
        }
        const reviewCards = planReviewSession({ itemStates, reviewItemsById, choicePools, today, reviewsDoneToday, dailyLimit, randomNumber: Math.random });
        const knownItemStates = itemStates.filter((itemState) => reviewItemsById.has(itemState.itemId));
        const plannedIds = new Set(reviewCards.map((reviewCard) => reviewCard.itemState.itemId));
        const laterDueDays = knownItemStates.filter((itemState) => !plannedIds.has(itemState.itemId)).map((itemState) => itemState.dueDay).sort();
        if (!isStillMounted) return;
        setScreenState({
          phase: 'overview',
          today,
          reviewCards,
          boxOverview: summarizeBoxes(knownItemStates),
          totalItemCount: knownItemStates.length,
          nextDueDay: laterDueDays[0] ?? null,
          isDailyLimitReached: reviewCards.length === 0 && knownItemStates.some((itemState) => itemState.dueDay <= today),
        });
      } catch (loadError) {
        recordAppError('review', loadError);
        if (isStillMounted) setScreenState({ phase: 'finished', reviewedCount: 0 });
      }
    })();
    return () => {
      isStillMounted = false;
    };
    // progressByLessonId is read once with the plan; later changes do not re-plan a running session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appSettings, areSettingsLoaded, choicePools, dailyLimit, extraRoundLessonId, isPlanned, reviewItemsById]);

  const { recordPracticeToday } = usePracticeStreak();
  const handleOutcomeChanged = useCallback((outcome: ReviewOutcome) => setCurrentOutcome(outcome), []);

  async function saveCurrentCardAndContinue() {
    if (screenState.phase !== 'session' || currentOutcome === null || isSaving) return;
    const reviewCard = screenState.reviewCards[screenState.cardIndex];
    if (!reviewCard) return;
    setIsSaving(true);
    setSaveFailed(false);
    try {
      // The extra round is practice on top: the Leitner plan (boxes, due days, daily count) stays as it is.
      if (!isExtraRound) {
        const updatedState = applyReviewOutcome(reviewCard.itemState, currentOutcome, reviewCard.exerciseType, screenState.today);
        await saveReviewResult({
          previousState: reviewCard.itemState,
          updatedState,
          outcome: currentOutcome,
          exerciseType: reviewCard.exerciseType,
          reviewedDay: screenState.today,
        });
      }
      recordPracticeToday();
      stopAllPlayback();
      setCurrentOutcome(null);
      const nextIndex = screenState.cardIndex + 1;
      setScreenState(nextIndex < screenState.reviewCards.length ? { ...screenState, cardIndex: nextIndex } : { phase: 'finished', reviewedCount: screenState.reviewCards.length });
    } catch (saveError) {
      recordAppError('review', saveError);
      setSaveFailed(true);
    } finally {
      setIsSaving(false);
    }
  }

  if (screenState.phase === 'loading') {
    return (
      <Screen>
        <BodyText isMuted>{text.loading}</BodyText>
      </Screen>
    );
  }

  if (screenState.phase === 'finished') {
    const extraRoundMessage = screenState.reviewedCount > 0 ? text.extraRoundFinishedMessage(screenState.reviewedCount) : text.extraRoundNothing;
    return (
      <Screen
        footer={
          closingEpisodeId ? (
            <ActionButton
              buttonSize="big"
              buttonLabel={germanTexts.episodeClosing.showClosingButton}
              iconName="trophy"
              onPress={() => router.replace({ pathname: '/episode-closing/[episodeId]', params: { episodeId: closingEpisodeId } })}
            />
          ) : (
            <ActionButton buttonSize="big" buttonLabel={text.backToHome} iconName="home" onPress={() => router.back()} />
          )
        }
      >
        <Heading>{isExtraRound ? text.extraRoundFinishedTitle : text.finishedTitle}</Heading>
        <BodyText>{isExtraRound ? extraRoundMessage : text.finishedMessage(screenState.reviewedCount)}</BodyText>
      </Screen>
    );
  }

  if (screenState.phase === 'overview') {
    const hasCards = screenState.reviewCards.length > 0;
    return (
      <Screen
        footer={
          hasCards ? (
            <ActionButton
              buttonSize="big"
              buttonLabel={text.start} iconName="play"
              onPress={() => setScreenState({ phase: 'session', today: screenState.today, reviewCards: screenState.reviewCards, cardIndex: 0 })}
            />
          ) : (
            <ActionButton buttonSize="big" buttonLabel={text.backToHome} iconName="home" onPress={() => router.back()} />
          )
        }
      >
        {screenState.totalItemCount === 0 ? (
          <BodyText>{text.nothingYet}</BodyText>
        ) : hasCards ? (
          <QuestionText>{text.intro(screenState.reviewCards.length)}</QuestionText>
        ) : (
          <>
            <QuestionText>{screenState.isDailyLimitReached ? text.dailyLimitReached : text.nothingDueToday}</QuestionText>
            {screenState.nextDueDay ? <BodyText>{text.nextReviewOn(describeDay(screenState.nextDueDay, screenState.today))}</BodyText> : null}
          </>
        )}
        {screenState.totalItemCount > 0 ? (
          <Card>
            <Text style={reviewStyles.sectionTitle}>{text.boxOverviewTitle}</Text>
            {screenState.boxOverview.map((boxOverview) => (
              <Text key={boxOverview.box} style={reviewStyles.boxLine}>
                {text.boxCount(text.boxNames[boxOverview.box], boxOverview.itemCount)}
              </Text>
            ))}
          </Card>
        ) : null}
        <DebugPanel location="practice" extraLines={[`today ${screenState.today} · limit ${dailyLimit} · items ${screenState.totalItemCount}`]} />
      </Screen>
    );
  }

  const reviewCard = screenState.reviewCards[screenState.cardIndex];
  if (!reviewCard) return null;
  return (
    <PracticeContextProvider practiceContext="review">
      <Screen
        footer={
          <ActionButton
            buttonSize="big"
            buttonLabel={text.continueButton} iconName="arrow-forward"
            isDisabled={currentOutcome === null}
            isBusy={isSaving}
            onPress={() => void saveCurrentCardAndContinue()}
          />
        }
      >
        <Text style={reviewStyles.counter}>{text.counter(screenState.cardIndex + 1, screenState.reviewCards.length)}</Text>
        <View style={reviewStyles.cardArea} key={reviewCard.itemState.itemId}>
          <ReviewExercise reviewCard={reviewCard} choicePools={choicePools} onOutcomeChanged={handleOutcomeChanged} />
        </View>
        {saveFailed ? <NoticeText>{text.saveFailed}</NoticeText> : null}
        <DebugPanel
          location="practice"
          extraLines={[
            `${reviewCard.itemState.itemId} · box ${reviewCard.itemState.box} · ${reviewCard.exerciseType} · due ${reviewCard.itemState.dueDay} · outcome ${currentOutcome ?? '-'}`,
          ]}
        />
      </Screen>
    </PracticeContextProvider>
  );
}

/** One card of the mixed review: the exercise type decides the component. */
function ReviewExercise({ reviewCard, choicePools, onOutcomeChanged }: { reviewCard: ReviewCard; choicePools: ChoicePools; onOutcomeChanged: (outcome: ReviewOutcome) => void }) {
  const reviewStyles = useReviewStyles();
  const { reviewItem, exerciseType } = reviewCard;
  switch (exerciseType) {
    case 'chooseMeaning':
    case 'chooseFrench':
    case 'listenAndChoose':
      return <ChoiceReviewCard reviewItem={reviewItem} exerciseType={exerciseType} choicePools={choicePools} onAnswered={onOutcomeChanged} />;
    case 'typeWord':
      return <TypeWordReviewCard reviewItem={reviewItem} onAnswered={onOutcomeChanged} />;
    case 'completeGap':
      return reviewItem.gap ? (
        <>
          <Text style={reviewStyles.exerciseType}>{text.exerciseTitles.completeGap}</Text>
          <GapChoiceExercise
            gapExercise={{ ...reviewItem.gap, instructionGerman: text.completeGapInstruction, solution: reviewItem.french }}
            onAnswered={(solvedWithoutHelp) => onOutcomeChanged(outcomeOfChoice(solvedWithoutHelp))}
          />
        </>
      ) : null;
    case 'sayFromGerman':
    case 'listenAndRepeat':
      return <SpeakingReviewCard reviewItem={reviewItem} exerciseType={exerciseType} onOutcomeChanged={onOutcomeChanged} />;
  }
}

const useReviewStyles = createThemedStyles((appColors) => ({
  counter: { fontSize: 18, color: appColors.mutedText },
  exerciseType: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  cardArea: { gap: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: appColors.text },
  boxLine: { fontSize: 18, color: appColors.text },
}));
