/**
 * Lesson flow: one step at a time with a big «Weiter». Progress is saved at the end of every step,
 * so closing the app in the middle resumes at the same step (PRD 4.1). «Weiter» stays locked until the
 * exercises of the step are done (findOpenRequirement).
 * PRD v7 §3.3: the difficulty is chosen at the start (default from the settings); the first-try score
 * of the visit is stored at the end and may lead to a soft proposal to change the default.
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { stopAllPlayback } from '../../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../../src/content/ContentContext';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { DifficultyChooser } from '../../src/difficulty/DifficultyChooser';
import { behaviorOf, suggestDifficultyChange, type DifficultyMode, type DifficultyProposal } from '../../src/difficulty/difficultyRules';
import { LessonDifficultyProvider } from '../../src/difficulty/LessonDifficultyContext';
import { LessonScoreSheet, speakingScoreOf } from '../../src/difficulty/lessonScore';
import { readRecentFinishedLessonRuns, saveFinishedLessonRun } from '../../src/persistence/lessonRunRepository';
import { SpeakingResultListenerProvider, SpeakingUnavailableListenerProvider } from '../../src/practice/PracticeContext';
import { useFontScale, useSettings } from '../../src/settings/SettingsContext';
import { debugPanelLabels } from '../../src/debug/debugPanelLabels';
import { germanTexts } from '../../src/i18n/de';
import { describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { recordAppError } from '../../src/persistence/errorLogRepository';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import {
  buildLessonSteps,
  describeStepPosition,
  findOpenRequirement,
  findResumeStepIndex,
  isFirstVisitOfStep,
  moveThroughCards,
  nextResumeStepKey,
  reviewItemIdsOfStep,
  type LessonStep,
} from '../../src/lesson/lessonSteps';
import { QuickCheckStep } from '../../src/lesson/steps/QuickCheckStep';
import { readSkippedStepKeys, type StepCompletionKind } from '../../src/persistence/lessonProgressRepository';
import { DialogueStep } from '../../src/lesson/steps/DialogueStep';
import { ExplanationStep } from '../../src/lesson/steps/ExplanationStep';
import { SceneStep } from '../../src/lesson/steps/SceneStep';
import { VocabularyStep } from '../../src/lesson/steps/VocabularyStep';
import { HoerenZuerstStep } from '../../src/lesson/steps/HoerenZuerstStep';
import { LesenStep } from '../../src/lesson/steps/LesenStep';
import { SchreibenStep } from '../../src/lesson/steps/SchreibenStep';
import { useMarkingsLegend } from '../../src/markings/MarkingsLegend';
import { MiniGameView } from '../../src/miniGames/MiniGameView';
import { SpeakingStep } from '../../src/practice/components/SpeakingStep';
import { ActionButton, ButtonRow } from '../../src/ui/ActionButton';
import type { AppIconName } from '../../src/ui/AppIcon';
import { Text } from '../../src/ui/AppText';
import { DraftBadge } from '../../src/ui/DraftBadge';
import { BodyText, Card, Eyebrow, Heading, HeroCard, ProgressBar, Screen, SectionHeader } from '../../src/ui/Screen';
import { useAppColors } from '../../src/ui/ThemeContext';

const text = germanTexts.lesson;
const difficultyText = germanTexts.difficulty;

const MINIMUM_FOOTER_WIDTH_FOR_BOTH_LABELS = 340;

const STEP_ICON: Record<LessonStep['kind'], AppIconName> = {
  scene: 'image-outline',
  hoerenZuerst: 'ear-outline',
  vocabulary: 'albums-outline',
  quickCheck: 'checkmark-done-outline',
  dialogue: 'chatbubbles-outline',
  explanation: 'bulb-outline',
  speaking: 'mic-outline',
  lesen: 'reader-outline',
  schreiben: 'create-outline',
  miniGame: 'extension-puzzle-outline',
};

/** The content stays as it was when the screen opened (no changes mid-session after a background update). */
export default function LessonScreen() {
  return (
    <ContentSnapshotProvider>
      <LessonScreenContent />
    </ContentSnapshotProvider>
  );
}

function LessonScreenContent() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const router = useRouter();
  const appColors = useAppColors();
  // Room for «Zurück» and «Weiter» side by side, measured in letters: large text on a small phone has less.
  const { width: windowWidth, fontScale: systemFontScale } = useWindowDimensions();
  const isFooterNarrow = windowWidth / (useFontScale() * systemFontScale) < MINIMUM_FOOTER_WIDTH_FOR_BOTH_LABELS;
  const contentLibrary = useContentLibrary();
  const { progressByLessonId, recordResumeStep, recordLessonFinished } = useLessonProgress();
  const foundLesson = useMemo(() => contentLibrary.findLesson(lessonId ?? ''), [contentLibrary, lessonId]);
  const lessonSteps = useMemo(() => (foundLesson ? buildLessonSteps(foundLesson.lesson) : []), [foundLesson]);

  // The resume position is read once, when the lesson opens.
  const [stepIndex, setStepIndex] = useState(() => findResumeStepIndex(lessonSteps, progressByLessonId.get(lessonId ?? '')?.resumeStepKey ?? null));
  /** The furthest step reached in this visit: «Zurück» never moves the saved resume position back. */
  const [furthestStepIndex, setFurthestStepIndex] = useState(stepIndex);
  const [isLessonFinished, setIsLessonFinished] = useState(false);
  /** This lesson was the last open one of its episode: «Weiter» leads to the closing screen. */
  const [hasJustCompletedEpisode, setHasJustCompletedEpisode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  /** Position in the vocabulary cards: «Weiter»/«Zurück» move one card before leaving the step. */
  const [vocabularyCardIndex, setVocabularyCardIndex] = useState(0);
  const { appSettings, updateSetting } = useSettings();
  const [lessonDifficultyMode, setLessonDifficultyMode] = useState<DifficultyMode>(appSettings.difficultyMode);
  /** «Hörtempo» is the default for new lessons: the lesson keeps the value it started with. */
  const [lessonListeningSpeed] = useState(appSettings.listeningSpeed);
  /** The chooser is offered when the lesson starts from the beginning, until she moves on. */
  const [isDifficultyChooserOffered] = useState(stepIndex === 0);
  const [difficultyProposal, setDifficultyProposal] = useState<DifficultyProposal | null>(null);
  const [acceptedProposalMode, setAcceptedProposalMode] = useState<DifficultyMode | null>(null);
  /** Mutable on purpose (no re-render per answer); a new sheet per visit of the screen. */
  const [scoreSheet] = useState(() => new LessonScoreSheet());
  const [lessonStartedAt] = useState(() => new Date().toISOString());
  const recordScoredItem = useCallback((itemId: string, wasFirstTryCorrect: boolean) => scoreSheet.recordFirstTry(itemId, wasFirstTryCorrect), [scoreSheet]);
  /** Steps whose exercises are done in this visit: they open «Weiter». */
  const [completedStepKeys, setCompletedStepKeys] = useState<ReadonlySet<string>>(() => new Set());
  const shownStepKey = lessonSteps[stepIndex]?.stepKey ?? null;
  const completeCurrentStep = useCallback(() => {
    if (shownStepKey !== null) setCompletedStepKeys((previousKeys) => (previousKeys.has(shownStepKey) ? previousKeys : new Set([...previousKeys, shownStepKey])));
  }, [shownStepKey]);
  const recordSpeakingScore = useCallback((exerciseId: string, resultType: string | null) => {
    const speakingScore = speakingScoreOf(resultType);
    if (speakingScore !== null) scoreSheet.recordFirstTry(exerciseId, speakingScore);
    // One word is no answer yet; any other judged attempt opens «Weiter», right or wrong.
    if (resultType !== 'tooShort') completeCurrentStep();
  }, [completeCurrentStep, scoreSheet]);

  useEffect(() => () => stopAllPlayback(), []);
  useEffect(() => stopAllPlayback(), [stepIndex]);
  // PRD v7 2.5: «Was bedeuten die Farben?» opens once by itself the first time marks are on screen.
  const { showMarkingsTutorialOnce } = useMarkingsLegend();
  const shownStepKind = lessonSteps[stepIndex]?.kind;
  useEffect(() => {
    if (shownStepKind === 'vocabulary' || shownStepKind === 'dialogue') showMarkingsTutorialOnce();
  }, [shownStepKind, showMarkingsTutorialOnce]);

  if (!foundLesson) {
    return (
      <Screen>
        <BodyText>{germanTexts.content.missingLesson}</BodyText>
      </Screen>
    );
  }
  const { lesson, episode } = foundLesson;
  const currentStep: LessonStep | undefined = lessonSteps[stepIndex];
  const isLastStep = stepIndex === lessonSteps.length - 1;
  const openRequirement = currentStep
    ? findOpenRequirement({
        lessonStep: currentStep,
        lesson,
        difficultyBehavior: behaviorOf(lessonDifficultyMode),
        completedStepKeys,
        stepIndex,
        furthestStepIndex,
      })
    : null;
  const stepPosition = describeStepPosition(lessonSteps, stepIndex);
  const stepEyebrowText = [
    text.stepCounter(stepPosition.stepNumber, stepPosition.stepCount),
    text.stepNames[stepPosition.stepKind],
    ...(stepPosition.exerciseNumber && stepPosition.exerciseCount ? [text.exerciseCounter(stepPosition.exerciseNumber, stepPosition.exerciseCount)] : []),
  ].join(' · ');
  const challengeStarter =
    lesson.skippableWithChallenge && lesson.canDoChallenge.length > 0 ? () => router.replace({ pathname: '/challenge/[lessonId]', params: { lessonId: lesson.id } }) : null;

  function handleContinuePress() {
    if (currentStep?.kind === 'vocabulary') {
      const cardMove = moveThroughCards(vocabularyCardIndex, lesson.vocabulary.length, 'forward');
      if (cardMove.kind === 'showCard') return setVocabularyCardIndex(cardMove.cardIndex);
    }
    void finishCurrentStep();
  }

  function handleBackPress() {
    if (currentStep?.kind === 'vocabulary') {
      const cardMove = moveThroughCards(vocabularyCardIndex, lesson.vocabulary.length, 'back');
      if (cardMove.kind === 'showCard') return setVocabularyCardIndex(cardMove.cardIndex);
    }
    // Coming back into the cards from the step after them shows the last card.
    if (lessonSteps[stepIndex - 1]?.kind === 'vocabulary') setVocabularyCardIndex(Math.max(0, lesson.vocabulary.length - 1));
    setStepIndex(stepIndex - 1);
  }

  /** The review items of every step passed with «Das kann ich schon» (also in an earlier visit). */
  async function collectKnownReviewItemIds(completionKindOfLastStep: StepCompletionKind): Promise<Set<string>> {
    const skippedStepKeys = await readSkippedStepKeys(lesson.id);
    if (completionKindOfLastStep === 'skipped' && currentStep) skippedStepKeys.add(currentStep.stepKey);
    return new Set([...skippedStepKeys].flatMap((stepKey) => reviewItemIdsOfStep(lesson, stepKey)));
  }

  /** completionKind 'skipped' = «Das kann ich schon» on this step (PRD v7 §4.12). */
  async function finishCurrentStep(completionKind: StepCompletionKind = 'done') {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isLastStep) {
        const wasEpisodeComplete = describeEpisodeCompletion(episode.lessonIds, progressByLessonId).isComplete;
        await recordLessonFinished(lesson, 'completed', currentStep?.stepKey ?? null, {
          lastStepCompletionKind: completionKind,
          knownReviewItemIds: await collectKnownReviewItemIds(completionKind),
        });
        setHasJustCompletedEpisode(!wasEpisodeComplete && describeEpisodeCompletion(episode.lessonIds, progressByLessonId, lesson.id).isComplete);
        await saveRunAndCheckProposal();
        setIsLessonFinished(true);
      } else {
        if (isFirstVisitOfStep(stepIndex, furthestStepIndex)) {
          await recordResumeStep(lesson.id, currentStep?.stepKey ?? '', nextResumeStepKey(lessonSteps, stepIndex), completionKind);
        }
        if (lessonSteps[stepIndex + 1]?.kind === 'vocabulary') setVocabularyCardIndex(0);
        setStepIndex(stepIndex + 1);
        setFurthestStepIndex((previousFurthest) => Math.max(previousFurthest, stepIndex + 1));
      }
    } catch (saveError) {
      // The step stays on screen; «Weiter» can simply be pressed again.
      recordAppError('progress', saveError);
    } finally {
      setIsSaving(false);
    }
  }

  /** Never blocks the end of the lesson: a failure only means no proposal this time. */
  async function saveRunAndCheckProposal() {
    try {
      await saveFinishedLessonRun({
        lessonId: lesson.id,
        difficultyMode: lessonDifficultyMode,
        startedAt: lessonStartedAt,
        finishedAt: new Date().toISOString(),
        ...scoreSheet.summarize(),
      });
      const recentRuns = await readRecentFinishedLessonRuns();
      setDifficultyProposal(suggestDifficultyChange(recentRuns, appSettings.difficultyMode, appSettings.difficultyRunsCountedAfter || null));
    } catch (runError) {
      recordAppError('progress', runError);
    }
  }

  function answerDifficultyProposal(isAccepted: boolean) {
    if (isAccepted && difficultyProposal) {
      updateSetting('difficultyMode', difficultyProposal.proposedMode);
      setAcceptedProposalMode(difficultyProposal.proposedMode);
    }
    updateSetting('difficultyRunsCountedAfter', new Date().toISOString());
    setDifficultyProposal(null);
  }

  if (isLessonFinished) {
    return (
      <Screen
        footer={
          hasJustCompletedEpisode ? (
            <ActionButton
              buttonSize="big"
              buttonLabel={germanTexts.episodeClosing.showClosingButton} iconName="trophy"
              onPress={() => router.replace({ pathname: '/episode-closing/[episodeId]', params: { episodeId: episode.id } })}
            />
          ) : (
            <ActionButton buttonSize="big" iconName="home" buttonLabel={text.backToHome} onPress={() => router.back()} />
          )
        }
      >
        <Stack.Screen options={{ title: lesson.titleGerman }} />
        <HeroCard>
          <Eyebrow iconName="trophy">{lesson.titleGerman}</Eyebrow>
          <Heading>{text.completedTitle}</Heading>
          <BodyText>{text.completedMessage}</BodyText>
        </HeroCard>
        {difficultyProposal ? (
          <Card>
            <SectionHeader iconName={difficultyProposal.direction === 'harder' ? 'trending-up' : 'leaf'}>
              {difficultyProposal.direction === 'harder' ? difficultyText.proposalHarderTitle : difficultyText.proposalEasierTitle}
            </SectionHeader>
            <BodyText>
              {(difficultyProposal.direction === 'harder' ? difficultyText.proposalHarderText : difficultyText.proposalEasierText)(
                difficultyText.labels[difficultyProposal.proposedMode],
              )}
            </BodyText>
            <ButtonRow>
              <ActionButton buttonLabel={difficultyText.proposalAccept} iconName="checkmark" isHighlighted onPress={() => answerDifficultyProposal(true)} />
              <ActionButton buttonLabel={difficultyText.proposalDecline} iconName="close" onPress={() => answerDifficultyProposal(false)} />
            </ButtonRow>
          </Card>
        ) : null}
        {acceptedProposalMode ? <BodyText>{difficultyText.proposalAccepted(difficultyText.labels[acceptedProposalMode])}</BodyText> : null}
        {lesson.reviewItems.length > 0 ? (
          <Card>
            <SectionHeader iconName="refresh">{text.extraRoundTitle}</SectionHeader>
            <BodyText>{text.extraRoundText}</BodyText>
            <ActionButton
              buttonLabel={text.extraRoundButton}
              iconName="play"
              onPress={() =>
                router.replace({
                  pathname: '/review-session',
                  params: { extraRoundLessonId: lesson.id, ...(hasJustCompletedEpisode ? { closingEpisodeId: episode.id } : {}) },
                })
              }
            />
          </Card>
        ) : null}
      </Screen>
    );
  }

  return (
    <LessonDifficultyProvider difficultyMode={lessonDifficultyMode} lessonListeningSpeed={lessonListeningSpeed} onScoredItem={recordScoredItem}>
      <SpeakingResultListenerProvider onSpeakingResult={recordSpeakingScore}>
      <SpeakingUnavailableListenerProvider onSpeakingUnavailable={completeCurrentStep}>
    <Screen
      footer={
        <View style={lessonStyles.footer}>
          {openRequirement ? <Text style={[lessonStyles.lockReason, { color: appColors.mutedText }]}>{text.continueLockedReasons[openRequirement]}</Text> : null}
          <View style={lessonStyles.footerRow}>
            {stepIndex > 0 ? (
              <ActionButton
                buttonLabel={text.backButton}
                isLabelHidden={isFooterNarrow}
                iconName="arrow-back"
                accessibilityHint={text.backButtonHint}
                isDisabled={isSaving}
                onPress={handleBackPress}
              />
            ) : null}
            <View style={lessonStyles.continueButton}>
              <ActionButton
                buttonSize="big"
                buttonLabel={isLastStep ? text.finishLesson : text.continueButton}
                iconName={openRequirement ? 'lock-closed' : isLastStep ? 'flag' : 'arrow-forward'}
                isIconAfterLabel={!isLastStep && !openRequirement}
                isBusy={isSaving}
                isDisabled={openRequirement !== null}
                accessibilityHint={openRequirement ? text.continueLockedReasons[openRequirement] : undefined}
                onPress={handleContinuePress}
              />
            </View>
          </View>
        </View>
      }
    >
      <Stack.Screen options={{ title: lesson.titleGerman }} />
      <View style={lessonStyles.progressHeader}>
        <Eyebrow iconName={currentStep ? STEP_ICON[currentStep.kind] : 'compass'}>{stepEyebrowText}</Eyebrow>
        {episode.status === 'draft' ? <DraftBadge /> : null}
        <ProgressBar progressFraction={(stepIndex + 1) / Math.max(1, lessonSteps.length)} />
      </View>
      {isDifficultyChooserOffered && stepIndex === 0 ? (
        <Card>
          <SectionHeader iconName="speedometer-outline">{difficultyText.lessonChooserTitle}</SectionHeader>
          <DifficultyChooser chosenMode={lessonDifficultyMode} onChoose={setLessonDifficultyMode} />
          <BodyText isMuted>{difficultyText.lessonChooserHint}</BodyText>
        </Card>
      ) : null}
      {currentStep?.kind === 'scene' ? <SceneStep lesson={lesson} onStartChallenge={challengeStarter} /> : null}
      {currentStep?.kind === 'hoerenZuerst' ? <HoerenZuerstStep lesson={lesson} episode={episode} onStartChallenge={challengeStarter} onCompleted={completeCurrentStep} /> : null}
      {currentStep?.kind === 'vocabulary' ? <VocabularyStep lesson={lesson} cardIndex={vocabularyCardIndex} onCardIndexChange={setVocabularyCardIndex} /> : null}
      {currentStep?.kind === 'quickCheck' ? <QuickCheckStep items={currentStep.items} onCompleted={completeCurrentStep} /> : null}
      {currentStep?.kind === 'dialogue' ? <DialogueStep lesson={lesson} episode={episode} /> : null}
      {currentStep?.kind === 'explanation' ? <ExplanationStep lesson={lesson} onCompleted={completeCurrentStep} /> : null}
      {currentStep?.kind === 'speaking' ? <SpeakingStep key={currentStep.stepKey} exercise={currentStep.exercise} characters={episode.characters} onContinue={() => void finishCurrentStep()} /> : null}
      {currentStep?.kind === 'lesen' ? <LesenStep lesson={lesson} onCompleted={completeCurrentStep} /> : null}
      {currentStep?.kind === 'schreiben' ? <SchreibenStep lesson={lesson} onCompleted={completeCurrentStep} /> : null}
      {currentStep?.kind === 'miniGame' ? <MiniGameView
          key={currentStep.miniGame.id}
          game={currentStep.miniGame}
          onFinished={(solvedWithoutHelp) => {
            recordScoredItem(currentStep.miniGame.id, solvedWithoutHelp);
            completeCurrentStep();
          }}
        /> : null}
      {stepIndex === 0 && challengeStarter ? null : (
        <View style={lessonStyles.stepSkipBox}>
          <BodyText isMuted>{text.stepSkipIntro}</BodyText>
          <ActionButton
            buttonLabel={text.stepSkipButton}
            iconName="flash"
            accessibilityHint={text.stepSkipHint}
            isDisabled={isSaving}
            onPress={() => void finishCurrentStep('skipped')}
          />
        </View>
      )}
      <DebugPanel
        location="practice"
        extraLines={[
          `step ${currentStep?.stepKey ?? '-'} · lesson ${lesson.id} · content ${contentLibrary.contentVersion}`,
          `${debugPanelLabels.difficulty} ${lessonDifficultyMode} · ${debugPanelLabels.score} ${JSON.stringify(scoreSheet.summarize())}`,
          ...(currentStep?.kind === 'scene' || currentStep?.kind === 'hoerenZuerst' ? [`${debugPanelLabels.sceneDescription}: ${lesson.scene.description}`] : []),
        ]}
      />
    </Screen>
      </SpeakingUnavailableListenerProvider>
      </SpeakingResultListenerProvider>
    </LessonDifficultyProvider>
  );
}

const lessonStyles = StyleSheet.create({
  footer: { gap: 8 },
  lockReason: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  progressHeader: { gap: 10 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  continueButton: { flex: 1 },
  stepSkipBox: { gap: 8, marginTop: 8 },
});
