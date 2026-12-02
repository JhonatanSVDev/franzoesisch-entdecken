import { useState } from 'react';
import { Text } from 'react-native';
import { assessOpenAnswer } from '../api/workerClient';
import { playAudioFile, speakFrench } from '../audio/audioPlayback';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { describeRecognitionErrorInGerman, useDeviceSpeechRecognition } from '../audio/useDeviceSpeechRecognition';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import { openQuestionCharacterName, openQuestionSuggestedAnswer, openQuestionText } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import {
  nothingHeardMessage,
  offlineOpenAnswerNotice,
  offlineOpenAnswerPraise,
  offlineOpenAnswerTooShort,
  onlineCheckUnavailableMessage,
} from '../feedback/feedbackTemplates';
import { useAttemptTracker } from '../feedback/useAttemptTracker';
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

const resultTypeLabels: Record<FeedbackResultType, string> = {
  perfekt: 'Perfekt',
  fast: 'Fast perfekt',
  nochmalZusammen: 'Nochmal zusammen',
};

/** Card 3 — free answer: any meaningful answer counts. */
export function OpenAnswerCard() {
  const wavRecorder = useWavRecorder();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const { registerAttempt, resetAttempts, continueOfferMessage } = useAttemptTracker();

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
    const assessmentOutcome = await assessOpenAnswer(finishedRecording.fileUri, fullQuestion, openQuestionSuggestedAnswer);
    setIsEvaluating(false);
    addDebugLogEntry({
      cardName: 'Karte 3 · Freie Antwort online',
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
        setNoticeMessage('Keine Internetverbindung. Ich schalte auf die Offline-Erkennung um – sprich bitte noch einmal.');
      } else {
        setNoticeMessage(onlineCheckUnavailableMessage);
      }
      return;
    }
    const { responseBody } = assessmentOutcome;
    if (responseBody.transcript.trim() === '') {
      setDisplayedFeedback(null);
      setNoticeMessage(nothingHeardMessage);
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
      cardName: 'Karte 3 · Freie Antwort offline',
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: recognitionOutcome,
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
    });
    const germanErrorDescription = describeRecognitionErrorInGerman(recognitionOutcome.errorCode);
    if (germanErrorDescription) {
      setNoticeMessage(germanErrorDescription);
      return;
    }
    const transcript = recognitionOutcome.transcript.trim();
    if (transcript === '') {
      setNoticeMessage(nothingHeardMessage);
      return;
    }
    const hasEnoughWords = countSpokenWords(transcript) >= feedbackThresholds.minimumWordsForOfflineOpenAnswer;
    setDisplayedFeedback({
      transcript,
      resultType: null,
      praiseMessage: hasEnoughWords ? offlineOpenAnswerPraise : offlineOpenAnswerTooShort,
      correctionMessage: null,
      correctedSentence: null,
      showSuggestedAnswerForComparison: hasEnoughWords,
      offlineNotice: hasEnoughWords ? offlineOpenAnswerNotice : null,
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
    if (!(await ensureMicrophonePermission())) return;
    try {
      await wavRecorder.start((finishedRecording) => void evaluateOnlineAnswer(finishedRecording));
    } catch (recordingError) {
      setNoticeMessage('Die Aufnahme konnte nicht starten. Versuch es gern noch einmal.');
      addDebugLogEntry({ cardName: 'Karte 3', usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  function handleContinue() {
    resetAttempts();
    setDisplayedFeedback(null);
    setLastRecordingUri(null);
  }

  const isCapturing = wavRecorder.isRecording || deviceRecognition.isListening;
  const speakButtonLabel = isCapturing ? 'Fertig' : isEvaluating ? 'Einen Moment …' : 'Antworten';

  return (
    <PracticeCard cardTitle="3 · Freie Antwort" cardSubtitle="Antworte, wie du möchtest – jede passende Antwort zählt.">
      <Text style={sentenceStyles.characterQuestion}>
        <Text style={sentenceStyles.characterName}>{openQuestionCharacterName} : </Text>
        {openQuestionText}
      </Text>
      <ButtonRow>
        <ActionButton buttonLabel="Frage anhören" onPress={() => speakFrench(openQuestionText)} />
        <ActionButton
          buttonLabel={isSuggestedAnswerVisible ? 'Beispiel verbergen' : 'Beispiel zeigen'}
          onPress={() => setIsSuggestedAnswerVisible((wasVisible) => !wasVisible)}
        />
      </ButtonRow>
      {isSuggestedAnswerVisible ? <Text style={sentenceStyles.suggestedAnswer}>{openQuestionSuggestedAnswer}</Text> : null}
      <ActionButton
        buttonSize="big"
        buttonLabel={speakButtonLabel}
        isHighlighted={isCapturing}
        isBusy={isEvaluating}
        onPress={() => void handleSpeakButton()}
      />
      <ButtonRow>
        <ActionButton
          buttonLabel={answerMode === 'online' ? 'Modus: online (genau)' : 'Modus: offline'}
          onPress={() => setAnswerMode((previousMode) => (previousMode === 'online' ? 'offline' : 'online'))}
        />
      </ButtonRow>
      {answerMode === 'offline' ? <Text style={sentenceStyles.modeInfo}>{describeRecognitionMode(deviceRecognition.capabilities)}</Text> : null}
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {displayedFeedback ? (
        <>
          <Text style={sentenceStyles.transcriptLabel}>
            Du hast gesagt: <Text style={sentenceStyles.transcript}>{displayedFeedback.transcript}</Text>
          </Text>
          {displayedFeedback.resultType ? (
            <Text style={sentenceStyles.transcriptLabel}>Ergebnis: {resultTypeLabels[displayedFeedback.resultType]}</Text>
          ) : null}
          <FeedbackPanel
            feedbackMessage={displayedFeedback.praiseMessage}
            correctionMessage={displayedFeedback.correctionMessage}
            correctedSentence={displayedFeedback.correctedSentence}
            continueOfferMessage={continueOfferMessage}
            onContinue={handleContinue}
          />
          {displayedFeedback.showSuggestedAnswerForComparison ? (
            <Text style={sentenceStyles.suggestedAnswer}>Beispiel: {openQuestionSuggestedAnswer}</Text>
          ) : null}
          {displayedFeedback.offlineNotice ? <NoticeText>{displayedFeedback.offlineNotice}</NoticeText> : null}
        </>
      ) : null}
      {lastRecordingUri && !isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel="Meine Aufnahme" onPress={() => playAudioFile(lastRecordingUri)} />
        </ButtonRow>
      ) : null}
    </PracticeCard>
  );
}
