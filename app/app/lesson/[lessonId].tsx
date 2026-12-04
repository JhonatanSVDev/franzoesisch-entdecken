/**
 * Lesson flow: one step at a time with a big «Weiter». Progress is saved at the end of every step,
 * so closing the app in the middle resumes at the same step (PRD 4.1).
 */
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '../../src/ui/AppText';
import { stopAllPlayback } from '../../src/audio/audioPlayback';
import { ContentSnapshotProvider, useContentLibrary } from '../../src/content/ContentContext';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { spanishDebugLabels } from '../../src/debug/spanishDebugTexts';
import { germanTexts } from '../../src/i18n/de';
import { describeEpisodeCompletion } from '../../src/episode/episodeClosing';
import { recordAppError } from '../../src/persistence/errorLogRepository';
import { useLessonProgress } from '../../src/lesson/LessonProgressContext';
import { buildLessonSteps, findResumeStepIndex, nextResumeStepKey, type LessonStep } from '../../src/lesson/lessonSteps';
import { DialogueStep } from '../../src/lesson/steps/DialogueStep';
import { ExplanationStep } from '../../src/lesson/steps/ExplanationStep';
import { SceneStep } from '../../src/lesson/steps/SceneStep';
import { VocabularyStep } from '../../src/lesson/steps/VocabularyStep';
import { MiniGameView } from '../../src/miniGames/MiniGameView';
import { SpeakingStep } from '../../src/practice/components/SpeakingStep';
import { ActionButton } from '../../src/ui/ActionButton';
import { BodyText, Heading, Screen } from '../../src/ui/Screen';
import { appColors } from '../../src/ui/theme';

const text = germanTexts.lesson;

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
  const [isLessonFinished, setIsLessonFinished] = useState(false);
  /** This lesson was the last open one of its episode: «Weiter» leads to the closing screen. */
  const [hasJustCompletedEpisode, setHasJustCompletedEpisode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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
        await recordResumeStep(lesson.id, currentStep?.stepKey ?? '', nextResumeStepKey(lessonSteps, stepIndex));
        setStepIndex((currentIndex) => currentIndex + 1);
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
              buttonLabel={germanTexts.episodeClosing.showClosingButton}
              onPress={() => router.replace({ pathname: '/episode/[episodeId]', params: { episodeId: episode.id } })}
            />
          ) : (
            <ActionButton buttonSize="big" buttonLabel={text.backToHome} onPress={() => router.back()} />
          )
        }
      >
        <Stack.Screen options={{ title: lesson.titleGerman }} />
        <Heading>{text.completedTitle}</Heading>
        <BodyText>{text.completedMessage}</BodyText>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <ActionButton
          buttonSize="big"
          buttonLabel={isLastStep ? text.finishLesson : text.continueButton}
          isBusy={isSaving}
          onPress={() => void finishCurrentStep()}
        />
      }
    >
      <Stack.Screen options={{ title: lesson.titleGerman }} />
      <Text style={lessonStyles.stepCounter}>{text.stepCounter(stepIndex + 1, lessonSteps.length)}</Text>
      {currentStep?.kind === 'scene' ? (
        <SceneStep
          lesson={lesson}
          onStartChallenge={
            lesson.skippableWithChallenge && lesson.canDoChallenge.length > 0
              ? () => router.replace({ pathname: '/challenge/[lessonId]', params: { lessonId: lesson.id } })
              : null
          }
        />
      ) : null}
      {currentStep?.kind === 'vocabulary' ? <VocabularyStep lesson={lesson} /> : null}
      {currentStep?.kind === 'dialogue' ? <DialogueStep lesson={lesson} episode={episode} /> : null}
      {currentStep?.kind === 'explanation' ? <ExplanationStep lesson={lesson} /> : null}
      {currentStep?.kind === 'speaking' ? <SpeakingStep exercise={currentStep.exercise} episode={episode} onContinue={() => void finishCurrentStep()} /> : null}
      {currentStep?.kind === 'miniGame' ? <MiniGameView key={currentStep.miniGame.id} game={currentStep.miniGame} onFinished={() => undefined} /> : null}
      <DebugPanel
        extraLines={[
          `step ${currentStep?.stepKey ?? '-'} · lesson ${lesson.id} · content ${contentLibrary.contentVersion}`,
          ...(currentStep?.kind === 'scene' ? [`${spanishDebugLabels.sceneDescription}: ${lesson.scene.description}`] : []),
        ]}
      />
    </Screen>
  );
}

const lessonStyles = StyleSheet.create({
  stepCounter: { fontSize: 15, color: appColors.mutedText },
});
