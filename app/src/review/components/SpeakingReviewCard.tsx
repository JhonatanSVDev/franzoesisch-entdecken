/**
 * Production cards (PRD 3.3: saying it is what makes a phrase "mastered"):
 * - sayFromGerman: the German meaning or task, the learner says the French;
 * - listenAndRepeat: the French audio and text, the learner repeats it.
 * What counts is the content (like Katrins Satz), online through Azure's transcript, offline through
 * the phone's recogniser. Without any recogniser the learner compares by ear and rates herself.
 */
import type { ReviewItem } from '@franzoesisch/content-schema';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assessScriptedPronunciation } from '../../api/workerClient';
import { playAudioFile } from '../../audio/audioPlayback';
import { useDebugLog } from '../../debug/debugLog';
import { germanTexts } from '../../i18n/de';
import { useAppConfig } from '../../practice/AppConfigContext';
import { GuidedFeedbackView, HintBox, SpeakArea, type ShownGuidedFeedback } from '../../practice/components/ExerciseParts';
import { chooseGuidedFeedback } from '../../practice/feedback/guidedFeedback';
import { evaluateAgainstAcceptedAnswers } from '../../practice/katrinsSatzEvaluation';
import { useSpeakingAttemptRecorder } from '../../practice/PracticeContext';
import { EMPTY_EXERCISE_PRACTICE_STATE, recordPracticeAttempt, type ExercisePracticeState } from '../../practice/practiceState';
import { useSpeechAttempt, type AttemptControls, type CapturedAttempt } from '../../practice/useSpeechAttempt';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { Text } from '../../ui/AppText';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { BodyText, Card, QuestionText } from '../../ui/Screen';
import type { ReviewOutcome } from '../leitner';
import { acceptedAnswersOf } from '../reviewContent';
import {
  EMPTY_SPEAKING_REVIEW_PROGRESS,
  firstWordsHint,
  outcomeOfSpeaking,
  recordSpeakingReviewAttempt,
  type SpeakingReviewProgress,
} from '../reviewSession';
import { createThemedStyles } from '../../ui/ThemeContext';

const text = germanTexts.review;
const speakingText = germanTexts.speaking;

interface SpeakingReviewCardProps {
  reviewItem: ReviewItem;
  exerciseType: 'sayFromGerman' | 'listenAndRepeat';
  /** Called after the first try and whenever the result changes; the screen saves the last one on «Weiter». */
  onOutcomeChanged: (outcome: ReviewOutcome) => void;
}

export function SpeakingReviewCard({ reviewItem, exerciseType, onOutcomeChanged }: SpeakingReviewCardProps) {
  const cardStyles = useCardStyles();
  const { appConfig, functionWordSet } = useAppConfig();
  const { addDebugLogEntry } = useDebugLog();
  const recordSpeakingAttempt = useSpeakingAttemptRecorder(reviewItem.id, `review:${exerciseType}`);
  const practiceStateRef = useRef<ExercisePracticeState>(EMPTY_EXERCISE_PRACTICE_STATE);
  const [reviewProgress, setReviewProgress] = useState<SpeakingReviewProgress>(EMPTY_SPEAKING_REVIEW_PROGRESS);
  const [shownFeedback, setShownFeedback] = useState<ShownGuidedFeedback | null>(null);
  const [isHintVisible, setIsHintVisible] = useState(false);
  const [isSolutionVisible, setIsSolutionVisible] = useState(exerciseType === 'listenAndRepeat');
  const [needsSelfCheck, setNeedsSelfCheck] = useState(false);
  const acceptedAnswers = useMemo(() => acceptedAnswersOf(reviewItem), [reviewItem]);
  const frenchText = reviewItem.french.sentence.cleanText;

  const updateProgress = setReviewProgress;

  useEffect(() => {
    // Nothing tried yet: no result, so «Weiter» stays off and a slip of the finger never moves a word down.
    if (reviewProgress === EMPTY_SPEAKING_REVIEW_PROGRESS) return;
    onOutcomeChanged(outcomeOfSpeaking(reviewProgress));
  }, [onOutcomeChanged, reviewProgress]);

  const showContentResult = useCallback(
    (transcript: string, captureMode: 'online' | 'offline') => {
      const practiceState = practiceStateRef.current;
      const { guidedResult } = evaluateAgainstAcceptedAnswers(transcript, acceptedAnswers, functionWordSet, appConfig.thresholds.offlineMaximumLevenshteinDistance);
      const selectedFeedback = chooseGuidedFeedback(guidedResult, 'basicOffline', practiceState.attemptCount + 1, practiceState.lastTemplateNumber);
      practiceStateRef.current = recordPracticeAttempt(practiceState, selectedFeedback.templateNumber, null);
      setShownFeedback({ guidedResult, ...selectedFeedback, showContinueButton: false, transcript });
      recordSpeakingAttempt(captureMode, guidedResult.resultType);
      updateProgress((previousProgress) => recordSpeakingReviewAttempt(previousProgress, guidedResult.resultType !== 'nochmalZusammen'));
    },
    [acceptedAnswers, appConfig.thresholds.offlineMaximumLevenshteinDistance, functionWordSet, recordSpeakingAttempt, updateProgress],
  );

  const evaluateAttempt = useCallback(
    async (capturedAttempt: CapturedAttempt, attemptControls: AttemptControls) => {
      if (capturedAttempt.captureMode === 'recordOnly') {
        setIsSolutionVisible(true);
        setNeedsSelfCheck(true);
        return;
      }
      if (capturedAttempt.captureMode === 'offline') {
        showContentResult(capturedAttempt.transcript, 'offline');
        return;
      }
      const assessmentOutcome = await assessScriptedPronunciation(capturedAttempt.recording.fileUri, frenchText);
      addDebugLogEntry({
        cardName: `Wiederholung ${reviewItem.id}`,
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
      });
      if (!assessmentOutcome.succeeded) {
        const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
        attemptControls.switchToOffline(isConnectionProblem ? speakingText.switchedToOffline : speakingText.onlineCheckUnavailable);
        return;
      }
      const transcript = assessmentOutcome.responseBody.transcript.trim();
      if (transcript === '') {
        attemptControls.showNotice(speakingText.nothingHeard);
        return;
      }
      showContentResult(transcript, 'online');
    },
    [addDebugLogEntry, frenchText, reviewItem.id, showContentResult],
  );
  const speechAttempt = useSpeechAttempt(`Wiederholung ${reviewItem.id}`, evaluateAttempt);

  function rateMyself(selfRatedOutcome: ReviewOutcome) {
    setNeedsSelfCheck(false);
    updateProgress((previousProgress) => ({
      ...previousProgress,
      wasSaidCorrectly: selfRatedOutcome !== 'incorrect',
      usedHint: previousProgress.usedHint || selfRatedOutcome === 'withHint',
    }));
  }

  return (
    <>
      <Text style={cardStyles.exerciseType}>{text.exerciseTitles[exerciseType]}</Text>
      {exerciseType === 'sayFromGerman' ? <QuestionText>{reviewItem.german ?? ''}</QuestionText> : null}
      {isSolutionVisible ? (
        <Card>
          {exerciseType === 'sayFromGerman' ? <BodyText isMuted>{text.solutionTitle}</BodyText> : null}
          <MarkedSentenceView sentence={reviewItem.french.sentence} />
          <ListenButtons spokenSentence={reviewItem.french} />
          {exerciseType === 'listenAndRepeat' && reviewItem.german ? <BodyText isMuted>{reviewItem.german}</BodyText> : null}
        </Card>
      ) : null}
      {isHintVisible && !isSolutionVisible ? (
        <HintBox>
          <BodyText>{text.hintFirstWords(firstWordsHint(frenchText))}</BodyText>
        </HintBox>
      ) : null}
      <SpeakArea speechAttempt={speechAttempt} />
      {shownFeedback ? <GuidedFeedbackView shownFeedback={shownFeedback} onContinue={() => undefined} /> : null}
      {needsSelfCheck ? (
        <Card>
          <BodyText>{text.selfCheckQuestion}</BodyText>
          <ButtonRow>
            <ActionButton buttonLabel={text.selfCheckCorrect} iconName="happy-outline" onPress={() => rateMyself('correct')} />
            <ActionButton buttonLabel={text.selfCheckWithHelp} iconName="thumbs-up-outline" onPress={() => rateMyself('withHint')} />
            <ActionButton buttonLabel={text.selfCheckNotYet} iconName="refresh" onPress={() => rateMyself('incorrect')} />
          </ButtonRow>
        </Card>
      ) : null}
      <ButtonRow>
        {exerciseType === 'sayFromGerman' && !isHintVisible && !isSolutionVisible ? (
          <ActionButton
            buttonLabel={text.showHint} iconName="bulb-outline"
            onPress={() => {
              setIsHintVisible(true);
              updateProgress((previousProgress) => ({ ...previousProgress, usedHint: true }));
            }}
          />
        ) : null}
        {!isSolutionVisible ? (
          <ActionButton
            buttonLabel={text.showSolution} iconName="eye-outline"
            onPress={() => {
              setIsSolutionVisible(true);
              updateProgress((previousProgress) => ({ ...previousProgress, usedSolution: true }));
            }}
          />
        ) : null}
        {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
          <ActionButton buttonLabel={speakingText.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
        ) : null}
      </ButtonRow>
    </>
  );
}

const useCardStyles = createThemedStyles((appColors) => ({
  exerciseType: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
}));
