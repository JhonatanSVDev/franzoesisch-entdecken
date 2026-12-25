/**
 * Nachsprechen (PRD 4.5): listen to the model, repeat it. Online: Azure pronunciation assessment
 * per word with the reviewed templates, consistency rule and build-time calibration. Offline:
 * the phone's recogniser, word comparison (basic mode, templates without pronunciation claims).
 */
import type { NachsprechenExercise as NachsprechenContent } from '@franzoesisch/content-schema';
import { useCallback, useRef, useState } from 'react';
import { Text } from '../../ui/AppText';
import { assessScriptedPronunciation } from '../../api/workerClient';
import { playAudioFile, speakFrench } from '../../audio/audioPlayback';
import { useSpokenSentencePlayer } from '../../audio/useSpokenSentencePlayer';
import { useDebugLog } from '../../debug/debugLog';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { Card } from '../../ui/Screen';
import { useAppConfig } from '../AppConfigContext';
import { chooseGuidedFeedback } from '../feedback/guidedFeedback';
import { EMPTY_EXERCISE_PRACTICE_STATE, recordPracticeAttempt, type ExercisePracticeState } from '../practiceState';
import { toReferenceCalibration } from '../referenceScores';
import { toAttemptWordRecords } from '../scoring/attemptHistory';
import { mapPronunciationToResult, mapWordComparisonToResult } from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';
import { useSpeakingAttemptRecorder } from '../PracticeContext';
import { useSpeechAttempt, type AttemptControls, type CapturedAttempt } from '../useSpeechAttempt';
import { ExerciseHeader, GuidedFeedbackView, SpeakArea, type ShownGuidedFeedback } from './ExerciseParts';
import { useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.speaking;

export function NachsprechenExercise({ exercise, voiceName, onContinue }: { exercise: NachsprechenContent; voiceName: string; onContinue: () => void }) {
  const appColors = useAppColors();
  const { appConfig, functionWordSet } = useAppConfig();
  const { addDebugLogEntry } = useDebugLog();
  const playSpokenSentence = useSpokenSentencePlayer();
  const practiceStateRef = useRef<ExercisePracticeState>(EMPTY_EXERCISE_PRACTICE_STATE);
  const [shownFeedback, setShownFeedback] = useState<ShownGuidedFeedback | null>(null);
  const referenceText = exercise.model.sentence.cleanText;
  const recordSpeakingAttempt = useSpeakingAttemptRecorder(exercise.id, 'nachsprechen');

  const evaluateAttempt = useCallback(
    async (capturedAttempt: CapturedAttempt, attemptControls: AttemptControls) => {
      const practiceState = practiceStateRef.current;
      if (capturedAttempt.captureMode === 'recordOnly') return; // compare by ear: «Meine Aufnahme» / «Vorbild anhören»

      if (capturedAttempt.captureMode === 'offline') {
        const guidedResult = mapWordComparisonToResult(
          compareTranscriptWithReference(referenceText, capturedAttempt.transcript, appConfig.thresholds.offlineMaximumLevenshteinDistance),
          functionWordSet,
        );
        const selectedFeedback = chooseGuidedFeedback(guidedResult, 'basicOffline', practiceState.attemptCount + 1, practiceState.lastTemplateNumber);
        practiceStateRef.current = recordPracticeAttempt(practiceState, selectedFeedback.templateNumber, null);
        setShownFeedback({ guidedResult, ...selectedFeedback, transcript: capturedAttempt.transcript });
        recordSpeakingAttempt('offline', guidedResult.resultType);
        return;
      }

      const assessmentOutcome = await assessScriptedPronunciation(capturedAttempt.recording.fileUri, referenceText);
      addDebugLogEntry({
        cardName: `Nachsprechen ${exercise.id}`,
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
        additionalInfo: { recordedMs: capturedAttempt.recording.durationMilliseconds, calibratedWords: exercise.referenceUnreliableWords },
      });
      if (!assessmentOutcome.succeeded) {
        const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
        attemptControls.switchToOffline(isConnectionProblem ? text.switchedToOffline : text.onlineCheckUnavailable);
        return;
      }
      const { responseBody } = assessmentOutcome;
      if (responseBody.recognitionStatus !== 'Success' || responseBody.words.length === 0) {
        attemptControls.showNotice(text.nothingHeard);
        return; // not counted as an attempt
      }
      const guidedResult = mapPronunciationToResult(responseBody.words, {
        thresholds: appConfig.thresholds,
        functionWordSet,
        previousAttempts: practiceState.onlineAttemptHistory,
        referenceCalibration: toReferenceCalibration(exercise),
      });
      const selectedFeedback = chooseGuidedFeedback(guidedResult, 'detailedOnline', practiceState.attemptCount + 1, practiceState.lastTemplateNumber);
      practiceStateRef.current = recordPracticeAttempt(practiceState, selectedFeedback.templateNumber, toAttemptWordRecords(responseBody.words));
      setShownFeedback({ guidedResult, ...selectedFeedback, transcript: null });
      recordSpeakingAttempt('online', guidedResult.resultType);
    },
    [addDebugLogEntry, appConfig, functionWordSet, exercise, recordSpeakingAttempt, referenceText],
  );

  const speechAttempt = useSpeechAttempt(`Nachsprechen ${exercise.id}`, evaluateAttempt);
  const wordToImprove = shownFeedback && !shownFeedback.showContinueButton ? shownFeedback.guidedResult.wordToImprove : null;

  return (
    <>
      <ExerciseHeader exerciseTitle={text.exerciseTitles.nachsprechen} instructionGerman={exercise.instructionGerman} />
      <Card>
        <MarkedSentenceView sentence={exercise.model.sentence} textSize="large" />
        {exercise.german ? <Text selectable style={{ fontSize: 18, color: appColors.mutedText }}>{exercise.german}</Text> : null}
        <ListenButtons spokenSentence={exercise.model} />
      </Card>
      <SpeakArea speechAttempt={speechAttempt} />
      {shownFeedback ? <GuidedFeedbackView shownFeedback={shownFeedback} onContinue={onContinue} /> : null}
      {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
          <ActionButton buttonLabel={text.listenToModel} iconName="volume-high" onPress={() => void playSpokenSentence(exercise.model, 'slow')} />
          {wordToImprove ? <ActionButton buttonLabel={text.listenToWord(wordToImprove)} iconName="ear-outline" onPress={() => void speakFrench(wordToImprove, 'slow', voiceName)} /> : null}
        </ButtonRow>
      ) : null}
    </>
  );
}
