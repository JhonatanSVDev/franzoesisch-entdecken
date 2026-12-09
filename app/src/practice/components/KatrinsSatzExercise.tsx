/**
 * Katrins Satz (PRD 4.5): say Katrin's line from a German hint. Closed exercises compare the
 * transcript with every accepted answer (content, not pronunciation — online Azure transcribes,
 * offline the phone). Open exercises (openEvaluation) are judged like a free answer.
 * evaluation "reference" (spelling «Double V, E, B, E, R.»): online like Nachsprechen — Azure scores
 * every word of the reference sentence; offline the letters of the transcript are compared.
 */
import type { KatrinsSatzExercise as KatrinsSatzContent } from '@franzoesisch/content-schema';
import { useCallback, useMemo, useRef, useState } from 'react';
import { assessScriptedPronunciation } from '../../api/workerClient';
import { playAudioFile } from '../../audio/audioPlayback';
import { useDebugLog } from '../../debug/debugLog';
import { useDifficultyBehavior } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { useAppConfig } from '../AppConfigContext';
import { chooseGuidedFeedback } from '../feedback/guidedFeedback';
import { buildNoteForOpenKatrinsSatz, evaluateAgainstAcceptedAnswers } from '../katrinsSatzEvaluation';
import { toReferenceCalibration } from '../referenceScores';
import { toAttemptWordRecords } from '../scoring/attemptHistory';
import { mapPronunciationToResult } from '../scoring/resultMapping';
import { spelledLettersOf } from '../scoring/spelledLetters';
import { EMPTY_EXERCISE_PRACTICE_STATE, recordPracticeAttempt, type ExercisePracticeState } from '../practiceState';
import { useSpeakingAttemptRecorder } from '../PracticeContext';
import { useOpenAnswerAttempt } from '../useOpenAnswerAttempt';
import { useSpeechAttempt, type AttemptControls, type CapturedAttempt } from '../useSpeechAttempt';
import { ExerciseHeader, GuidedFeedbackView, HintBox, SpeakArea, type ShownGuidedFeedback } from './ExerciseParts';
import { OpenFeedbackView } from './OpenFeedbackView';

const text = germanTexts.speaking;
const NO_FUNCTION_WORDS: ReadonlySet<string> = new Set();

interface KatrinsSatzProps {
  exercise: KatrinsSatzContent;
  onContinue: () => void;
}

/** Entspannt: already open; Herausfordernd: no suggested answer at all (PRD v7 §3.3). */
function ModelHint({ exercise }: { exercise: KatrinsSatzContent }) {
  const difficultyBehavior = useDifficultyBehavior();
  const [isHintVisible, setIsHintVisible] = useState(difficultyBehavior.areHintsOpenByDefault);
  if (difficultyBehavior.areSuggestedAnswersHidden) return null;
  return (
    <>
      <ButtonRow>
        <ActionButton buttonLabel={isHintVisible ? text.hideHint : text.showHint} iconName="bulb-outline" onPress={() => setIsHintVisible((wasVisible) => !wasVisible)} />
      </ButtonRow>
      {isHintVisible ? (
        <HintBox>
          <MarkedSentenceView sentence={exercise.model.sentence} />
          <ListenButtons spokenSentence={exercise.model} />
        </HintBox>
      ) : null}
    </>
  );
}

function ClosedKatrinsSatz({ exercise, onContinue }: KatrinsSatzProps) {
  const { appConfig, functionWordSet } = useAppConfig();
  const { addDebugLogEntry } = useDebugLog();
  const practiceStateRef = useRef<ExercisePracticeState>(EMPTY_EXERCISE_PRACTICE_STATE);
  const [shownFeedback, setShownFeedback] = useState<ShownGuidedFeedback | null>(null);
  const recordSpeakingAttempt = useSpeakingAttemptRecorder(exercise.id, 'katrinsSatz');
  const isReferenceEvaluation = exercise.evaluation === 'reference';
  const isSpelling = spelledLettersOf(exercise.model.sentence.cleanText) !== null;

  const showContentResult = useCallback(
    (transcript: string, captureMode: 'online' | 'offline') => {
      const practiceState = practiceStateRef.current;
      const { guidedResult } = evaluateAgainstAcceptedAnswers(
        transcript,
        exercise.acceptedAnswers,
        functionWordSet,
        appConfig.thresholds.offlineMaximumLevenshteinDistance,
      );
      // Content is judged, not pronunciation: templates that never claim anything about the accent.
      const selectedFeedback = chooseGuidedFeedback(guidedResult, 'basicOffline', practiceState.attemptCount + 1, practiceState.lastTemplateNumber);
      practiceStateRef.current = recordPracticeAttempt(practiceState, selectedFeedback.templateNumber, null);
      setShownFeedback({ guidedResult, ...selectedFeedback, transcript });
      recordSpeakingAttempt(captureMode, guidedResult.resultType);
    },
    [appConfig.thresholds.offlineMaximumLevenshteinDistance, exercise.acceptedAnswers, functionWordSet, recordSpeakingAttempt],
  );

  const evaluateAttempt = useCallback(
    async (capturedAttempt: CapturedAttempt, attemptControls: AttemptControls) => {
      if (capturedAttempt.captureMode === 'recordOnly') return;
      if (capturedAttempt.captureMode === 'offline') {
        showContentResult(capturedAttempt.transcript, 'offline');
        return;
      }
      const referenceText = isReferenceEvaluation ? exercise.model.sentence.cleanText : (exercise.acceptedAnswers[0] ?? '');
      const assessmentOutcome = await assessScriptedPronunciation(capturedAttempt.recording.fileUri, referenceText);
      addDebugLogEntry({
        cardName: `Katrins Satz ${exercise.id}`,
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
        ...(isReferenceEvaluation
          ? {
              additionalInfo: {
                evaluation: 'reference',
                recordedMs: capturedAttempt.recording.durationMilliseconds,
                calibratedWords: exercise.referenceUnreliableWords ?? [],
              },
            }
          : {}),
      });
      if (!assessmentOutcome.succeeded) {
        const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
        attemptControls.switchToOffline(isConnectionProblem ? text.switchedToOffline : text.onlineCheckUnavailable);
        return;
      }
      if (isReferenceEvaluation) {
        const { responseBody } = assessmentOutcome;
        if (responseBody.recognitionStatus !== 'Success' || responseBody.words.length === 0) {
          attemptControls.showNotice(text.nothingHeard);
          return; // not counted as an attempt
        }
        const practiceState = practiceStateRef.current;
        const guidedResult = mapPronunciationToResult(responseBody.words, {
          thresholds: appConfig.thresholds,
          // A spelling: every letter counts, none is a function word ("a", "y").
          functionWordSet: isSpelling ? NO_FUNCTION_WORDS : functionWordSet,
          previousAttempts: practiceState.onlineAttemptHistory,
          referenceCalibration: toReferenceCalibration(exercise),
        });
        const selectedFeedback = chooseGuidedFeedback(guidedResult, 'detailedOnline', practiceState.attemptCount + 1, practiceState.lastTemplateNumber);
        practiceStateRef.current = recordPracticeAttempt(practiceState, selectedFeedback.templateNumber, toAttemptWordRecords(responseBody.words));
        setShownFeedback({ guidedResult, ...selectedFeedback, transcript: null });
        recordSpeakingAttempt('online', guidedResult.resultType);
        return;
      }
      const transcript = assessmentOutcome.responseBody.transcript.trim();
      if (transcript === '') {
        attemptControls.showNotice(text.nothingHeard);
        return;
      }
      showContentResult(transcript, 'online');
    },
    [addDebugLogEntry, appConfig.thresholds, exercise, functionWordSet, isReferenceEvaluation, isSpelling, recordSpeakingAttempt, showContentResult],
  );
  const speechAttempt = useSpeechAttempt(`Katrins Satz ${exercise.id}`, evaluateAttempt);

  return (
    <>
      <ExerciseHeader exerciseTitle={text.exerciseTitles.katrinsSatz} instructionGerman={exercise.instructionGerman} />
      <ModelHint exercise={exercise} />
      <SpeakArea speechAttempt={speechAttempt} />
      {shownFeedback ? <GuidedFeedbackView shownFeedback={shownFeedback} onContinue={onContinue} /> : null}
      {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
        </ButtonRow>
      ) : null}
    </>
  );
}

function OpenKatrinsSatz({ exercise, onContinue }: KatrinsSatzProps) {
  const openAnswerRequest = useMemo(
    () => ({
      question: exercise.instructionGerman,
      suggestedAnswer: exercise.model.sentence.cleanText,
      noteForModel: buildNoteForOpenKatrinsSatz(exercise.instructionGerman, exercise.requiredWords, exercise.acceptedAnswers),
    }),
    [exercise],
  );
  const { speechAttempt, shownFeedback } = useOpenAnswerAttempt(`Katrins Satz ${exercise.id}`, openAnswerRequest, exercise.requiredWords, {
    exerciseId: exercise.id,
    exerciseType: 'katrinsSatz',
  });
  return (
    <>
      <ExerciseHeader exerciseTitle={text.exerciseTitles.katrinsSatz} instructionGerman={exercise.instructionGerman} />
      <ModelHint exercise={exercise} />
      <SpeakArea speechAttempt={speechAttempt} />
      {shownFeedback ? <OpenFeedbackView shownFeedback={shownFeedback} suggestedAnswer={exercise.model.sentence.cleanText} onContinue={onContinue} /> : null}
      {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
        </ButtonRow>
      ) : null}
    </>
  );
}

export function KatrinsSatzExercise(props: KatrinsSatzProps) {
  return props.exercise.openEvaluation ? <OpenKatrinsSatz {...props} /> : <ClosedKatrinsSatz {...props} />;
}
