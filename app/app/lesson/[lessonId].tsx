/**
 * Lesson flow: one step at a time with a big «Weiter». Progress is saved at the end of every step,
 * so closing the app in the middle resumes at the same step (PRD 4.1).
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { stopAllPlayback } from '../../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../../src/content/ContentContext';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { spanishDebugLabels } from '../../src/debug/spanishDebugTexts';
import { germanTexts } from '../../src/i18n/de';
import { describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { recordAppError } from '../../src/persistence/errorLogRepository';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { buildLessonSteps, describeStepPosition, findResumeStepIndex, isFirstVisitOfStep, moveThroughCards, nextResumeStepKey, type LessonStep } from '../../src/lesson/lessonSteps';
import { DialogueStep } from '../../src/lesson/steps/DialogueStep';
import { ExplanationStep } from '../../src/lesson/steps/ExplanationStep';
import { SceneStep } from '../../src/lesson/steps/SceneStep';
import { VocabularyStep } from '../../src/lesson/steps/VocabularyStep';
import { HoerenZuerstStep } from '../../src/lesson/steps/HoerenZuerstStep';
import { LesenStep } from '../../src/lesson/steps/LesenStep';
import { SchreibenStep } from '../../src/lesson/steps/SchreibenStep';
import { MiniGameView } from '../../src/miniGames/MiniGameView';
import { SpeakingStep } from '../../src/practice/components/SpeakingStep';
import { ActionButton } from '../../src/ui/ActionButton';
import type { AppIconName } from '../../src/ui/AppIcon';
import { BodyText, Eyebrow, Heading, HeroCard, ProgressBar, Screen } from '../../src/ui/Screen';

const text = germanTexts.lesson;

const STEP_ICON: Record<LessonStep['kind'], AppIconName> = {
  scene: 'image-outline',
  hoerenZuerst: 'ear-outline',
  vocabulary: 'albums-outline',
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

  useEffect(() => () => stopAllPlayback(), []);
  useEffect(() => stopAllPlayback(), [stepIndex]);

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

  async function finishCurrentStep() {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isLastStep) {
        const wasEpisodeComplete = describeEpisodeCompletion(episode.lessonIds, progressByLessonId).isComplete;
        await recordLessonFinished(lesson, 'completed', currentStep?.stepKey ?? null);
        setHasJustCompletedEpisode(!wasEpisodeComplete && describeEpisodeCompletion(episode.lessonIds, progressByLessonId, lesson.id).isComplete);
        setIsLessonFinished(true);
      } else {
        if (isFirstVisitOfStep(stepIndex, furthestStepIndex)) {
          await recordResumeStep(lesson.id, currentStep?.stepKey ?? '', nextResumeStepKey(lessonSteps, stepIndex));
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

  if (isLessonFinished) {
    return (
      <Screen
        footer={
          hasJustCompletedEpisode ? (
            <ActionButton
              buttonSize="big"
              buttonLabel={germanTexts.episodeClosing.showClosingButton} iconName="trophy"
              onPress={() => router.replace({ pathname: '/episode/[episodeId]', params: { episodeId: episode.id } })}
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
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <View style={lessonStyles.footerRow}>
          {stepIndex > 0 ? (
            <ActionButton
              buttonLabel={text.backButton}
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
              iconName={isLastStep ? 'flag' : 'arrow-forward'}
              isIconAfterLabel={!isLastStep}
              isBusy={isSaving}
              onPress={handleContinuePress}
            />
          </View>
        </View>
      }
    >
      <Stack.Screen options={{ title: lesson.titleGerman }} />
      <View style={lessonStyles.progressHeader}>
        <Eyebrow iconName={currentStep ? STEP_ICON[currentStep.kind] : 'compass'}>{stepEyebrowText}</Eyebrow>
        <ProgressBar progressFraction={(stepIndex + 1) / Math.max(1, lessonSteps.length)} />
      </View>
      {currentStep?.kind === 'scene' ? <SceneStep lesson={lesson} onStartChallenge={challengeStarter} /> : null}
      {currentStep?.kind === 'hoerenZuerst' ? <HoerenZuerstStep lesson={lesson} episode={episode} onStartChallenge={challengeStarter} /> : null}
      {currentStep?.kind === 'vocabulary' ? <VocabularyStep lesson={lesson} cardIndex={vocabularyCardIndex} onCardIndexChange={setVocabularyCardIndex} /> : null}
      {currentStep?.kind === 'dialogue' ? <DialogueStep lesson={lesson} episode={episode} /> : null}
      {currentStep?.kind === 'explanation' ? <ExplanationStep lesson={lesson} /> : null}
      {currentStep?.kind === 'speaking' ? <SpeakingStep key={currentStep.stepKey} exercise={currentStep.exercise} episode={episode} onContinue={() => void finishCurrentStep()} /> : null}
      {currentStep?.kind === 'lesen' ? <LesenStep lesson={lesson} /> : null}
      {currentStep?.kind === 'schreiben' ? <SchreibenStep lesson={lesson} /> : null}
      {currentStep?.kind === 'miniGame' ? <MiniGameView key={currentStep.miniGame.id} game={currentStep.miniGame} onFinished={() => undefined} /> : null}
      <DebugPanel
        extraLines={[
          `step ${currentStep?.stepKey ?? '-'} · lesson ${lesson.id} · content ${contentLibrary.contentVersion}`,
          ...(currentStep?.kind === 'scene' || currentStep?.kind === 'hoerenZuerst' ? [`${spanishDebugLabels.sceneDescription}: ${lesson.scene.description}`] : []),
        ]}
      />
    </Screen>
  );
}

const lessonStyles = StyleSheet.create({
  progressHeader: { gap: 10 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  continueButton: { flex: 1 },
});
