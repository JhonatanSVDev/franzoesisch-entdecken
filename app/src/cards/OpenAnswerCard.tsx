import { useState } from 'react';
import { Text } from 'react-native';
import { assessOpenAnswer } from '../api/workerClient';
import { playAudioFile, speakFrench } from '../audio/audioPlayback';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { describeRecognitionError, useDeviceSpeechRecognition } from '../audio/useDeviceSpeechRecognition';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import {
  openQuestionCharacterName,
  openQuestionSpanishTranslation,
  openQuestionSuggestedAnswer,
  openQuestionSuggestedAnswerSpanish,
  openQuestionText,
} from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { useAttemptTracker } from '../feedback/useAttemptTracker';
import { useUiLanguage } from '../i18n/UiLanguageContext';
import { feedbackThresholds } from '../scoring/feedbackThresholds';
import type { FeedbackResultType } from '../scoring/resultMapping';
import { countSpokenWords } from '../scoring/textNormalization';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { describeRecognitionMode } from './ScriptedOfflineCard';
import { sentenceStyles } from './sentenceStyles';

type AnswerMode = 'online' | 'offline';

interface DisplayedOpenFeedback {
  transcript: string;
  resultType: FeedbackResultType | null;
  praiseMessage: string;
  correctionMessage: string | null;
  correctedSentence: string | null;
  showSuggestedAnswerForComparison: boolean;
  offlineNotice: string | null;
}

/** Card 3 — free answer: any meaningful answer counts. */
export function OpenAnswerCard() {
  const { uiLanguage, text, feedbackText } = useUiLanguage();
  const wavRecorder = useWavRecorder();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const { registerAttempt, resetAttempts, continueOfferMessage } = useAttemptTracker(feedbackText.continueOfferMessages);

  const [answerMode, setAnswerMode] = useState<AnswerMode>('online');
  const [isSuggestedAnswerVisible, setIsSuggestedAnswerVisible] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [displayedFeedback, setDisplayedFeedback] = useState<DisplayedOpenFeedback | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastRecordingUri, setLastRecordingUri] = useState<string | null>(null);

  const fullQuestion = `${openQuestionCharacterName} : ${openQuestionText}`;

  async function evaluateOnlineAnswer(finishedRecording: FinishedWavRecording) {
    setIsEvaluating(true);
    setLastRecordingUri(finishedRecording.fileUri);
    const assessmentOutcome = await assessOpenAnswer(finishedRecording.fileUri, fullQuestion, openQuestionSuggestedAnswer, uiLanguage);
    setIsEvaluating(false);
    addDebugLogEntry({
      cardName: 'Card 3 · open answer online',
      usedMode: 'online',
      latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
      succeeded: assessmentOutcome.succeeded,
      rawResponseBody: assessmentOutcome.rawResponseBody,
      errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
      additionalInfo: { recordedMs: finishedRecording.durationMilliseconds },
    });

    if (!assessmentOutcome.succeeded) {
      const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
      if (isConnectionProblem) {
        setAnswerMode('offline');
        setNoticeMessage(text.switchedToOffline);
      } else {
        setNoticeMessage(feedbackText.onlineCheckUnavailableMessage);
      }
      return;
    }
    const { responseBody } = assessmentOutcome;
    if (responseBody.transcript.trim() === '') {
      setDisplayedFeedback(null);
      setNoticeMessage(feedbackText.nothingHeardMessage);
      return;
    }
    setDisplayedFeedback({
      transcript: responseBody.transcript,
      resultType: responseBody.resultType,
      praiseMessage: responseBody.praiseGerman,
      correctionMessage: responseBody.correctionGerman,
      correctedSentence: responseBody.correctedSentence,
      showSuggestedAnswerForComparison: false,
      offlineNotice: null,
    });
    registerAttempt(responseBody.resultType);
  }

  async function answerOffline() {
    const recognitionOutcome = await deviceRecognition.listenOnce();
    addDebugLogEntry({
      cardName: 'Card 3 · open answer offline',
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: recognitionOutcome,
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
    });
    const recognitionErrorDescription = describeRecognitionError(recognitionOutcome.errorCode, text);
    if (recognitionErrorDescription) {
      setNoticeMessage(recognitionErrorDescription);
      return;
    }
    const transcript = recognitionOutcome.transcript.trim();
    if (transcript === '') {
      setNoticeMessage(feedbackText.nothingHeardMessage);
      return;
    }
    const hasEnoughWords = countSpokenWords(transcript) >= feedbackThresholds.minimumWordsForOfflineOpenAnswer;
    setDisplayedFeedback({
      transcript,
      resultType: null,
      praiseMessage: hasEnoughWords ? feedbackText.offlineOpenAnswerPraise : feedbackText.offlineOpenAnswerTooShort,
      correctionMessage: null,
      correctedSentence: null,
      showSuggestedAnswerForComparison: hasEnoughWords,
      offlineNotice: hasEnoughWords ? feedbackText.offlineOpenAnswerNotice : null,
    });
    if (hasEnoughWords) registerAttempt('fast');
  }

  async function handleSpeakButton() {
    if (wavRecorder.isRecording) {
      await wavRecorder.stop();
      return;
    }
    if (deviceRecognition.isListening) {
      deviceRecognition.stopListening();
      return;
    }
    setNoticeMessage(null);
    setDisplayedFeedback(null);
    if (answerMode === 'offline') {
      await answerOffline();
      return;
    }
    if (!(await ensureMicrophonePermission(text))) return;
    try {
      await wavRecorder.start((finishedRecording) => void evaluateOnlineAnswer(finishedRecording));
    } catch (recordingError) {
      setNoticeMessage(text.recordingCouldNotStart);
      addDebugLogEntry({ cardName: 'Card 3', usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  function handleContinue() {
    resetAttempts();
    setDisplayedFeedback(null);
    setLastRecordingUri(null);
  }

  const isCapturing = wavRecorder.isRecording || deviceRecognition.isListening;
  const speakButtonLabel = isCapturing ? text.finish : isEvaluating ? text.oneMoment : text.answer;

  return (
    <PracticeCard cardTitle={text.card3Title} cardSubtitle={text.card3Subtitle}>
      <Text style={sentenceStyles.characterQuestion}>
        <Text style={sentenceStyles.characterName}>{openQuestionCharacterName} : </Text>
        {openQuestionText}
      </Text>
      {uiLanguage === 'es' ? <Text style={sentenceStyles.translation}>{openQuestionSpanishTranslation}</Text> : null}
      <ButtonRow>
        <ActionButton buttonLabel={text.listenToQuestion} onPress={() => speakFrench(openQuestionText)} />
        <ActionButton
          buttonLabel={isSuggestedAnswerVisible ? text.hideExample : text.showExample}
          onPress={() => setIsSuggestedAnswerVisible((wasVisible) => !wasVisible)}
        />
      </ButtonRow>
      {isSuggestedAnswerVisible ? (
        <Text style={sentenceStyles.suggestedAnswer}>
          {openQuestionSuggestedAnswer}
          {uiLanguage === 'es' ? ` — ${openQuestionSuggestedAnswerSpanish}` : ''}
        </Text>
      ) : null}
      <ActionButton
        buttonSize="big"
        buttonLabel={speakButtonLabel}
        isHighlighted={isCapturing}
        isBusy={isEvaluating}
        onPress={() => void handleSpeakButton()}
      />
      <ButtonRow>
        <ActionButton
          buttonLabel={answerMode === 'online' ? text.modeOnline : text.modeOffline}
          onPress={() => setAnswerMode((previousMode) => (previousMode === 'online' ? 'offline' : 'online'))}
        />
      </ButtonRow>
      {answerMode === 'offline' ? (
        <Text style={sentenceStyles.modeInfo}>{describeRecognitionMode(deviceRecognition.capabilities, text)}</Text>
      ) : null}
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {displayedFeedback ? (
        <>
          <Text style={sentenceStyles.transcriptLabel}>
            {text.youSaidLabel}
            <Text style={sentenceStyles.transcript}>{displayedFeedback.transcript}</Text>
          </Text>
          {displayedFeedback.resultType ? (
            <Text style={sentenceStyles.transcriptLabel}>
              {text.resultLabel}
              {text.resultTypeLabels[displayedFeedback.resultType]}
            </Text>
          ) : null}
          <FeedbackPanel
            feedbackMessage={displayedFeedback.praiseMessage}
            correctionMessage={displayedFeedback.correctionMessage}
            correctedSentence={displayedFeedback.correctedSentence}
            continueOfferMessage={continueOfferMessage}
            continueButtonLabel={text.continueButton}
            onContinue={handleContinue}
          />
          {displayedFeedback.showSuggestedAnswerForComparison ? (
            <Text style={sentenceStyles.suggestedAnswer}>
              {text.exampleLabel}
              {openQuestionSuggestedAnswer}
            </Text>
          ) : null}
          {displayedFeedback.offlineNotice ? <NoticeText>{displayedFeedback.offlineNotice}</NoticeText> : null}
        </>
      ) : null}
      {lastRecordingUri && !isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} onPress={() => playAudioFile(lastRecordingUri)} />
        </ButtonRow>
      ) : null}
    </PracticeCard>
  );
}
