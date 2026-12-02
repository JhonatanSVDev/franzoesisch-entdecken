import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { assessScriptedPronunciation } from '../api/workerClient';
import { playAudioFile, SLOW_SPEECH_RATE, speakFrench } from '../audio/audioPlayback';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import { guidedReferenceSentence } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { createFeedbackMessagePicker } from '../feedback/feedbackMessageBuilder';
import { nothingHeardMessage, onlineCheckUnavailableMessage } from '../feedback/feedbackTemplates';
import { useAttemptTracker } from '../feedback/useAttemptTracker';
import { mapPronunciationToResult, type GuidedSentenceResult } from '../scoring/resultMapping';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { WordHighlightRow } from '../ui/WordHighlightRow';
import { sentenceStyles } from './sentenceStyles';

/** Card 1 — guided sentence, detailed online pronunciation assessment (Azure via Worker). */
export function ScriptedOnlineCard() {
  const wavRecorder = useWavRecorder();
  const { addDebugLogEntry } = useDebugLog();
  const { registerAttempt, resetAttempts, continueOfferMessage } = useAttemptTracker();
  const pickFeedbackMessage = useMemo(() => createFeedbackMessagePicker(), []);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [guidedResult, setGuidedResult] = useState<GuidedSentenceResult | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastRecordingUri, setLastRecordingUri] = useState<string | null>(null);

  async function evaluateRecording(finishedRecording: FinishedWavRecording) {
    setIsEvaluating(true);
    setLastRecordingUri(finishedRecording.fileUri);
    const assessmentOutcome = await assessScriptedPronunciation(finishedRecording.fileUri, guidedReferenceSentence);
    setIsEvaluating(false);

    addDebugLogEntry({
      cardName: 'Karte 1 · Nachsprechen online',
      usedMode: 'online',
      latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
      succeeded: assessmentOutcome.succeeded,
      rawResponseBody: assessmentOutcome.rawResponseBody,
      errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
      additionalInfo: {
        recordedMs: finishedRecording.durationMilliseconds,
        recorderFormat: `${finishedRecording.sampleRateHz} Hz / ${finishedRecording.channelCount} ch / ${finishedRecording.bitDepth} bit`,
        autoStoppedAt15s: finishedRecording.stoppedBecauseOfMaximumDuration,
      },
    });

    if (!assessmentOutcome.succeeded) {
      setNoticeMessage(onlineCheckUnavailableMessage);
      return;
    }
    const { responseBody } = assessmentOutcome;
    if (responseBody.recognitionStatus !== 'Success' || responseBody.words.length === 0) {
      setGuidedResult(null);
      setFeedbackMessage(nothingHeardMessage);
      return; // not counted as an attempt
    }
    const mappedResult = mapPronunciationToResult(responseBody.words);
    setGuidedResult(mappedResult);
    setFeedbackMessage(pickFeedbackMessage(mappedResult.resultType, mappedResult));
    registerAttempt(mappedResult.resultType);
  }

  async function handleSpeakButton() {
    if (wavRecorder.isRecording) {
      await wavRecorder.stop();
      return;
    }
    if (!(await ensureMicrophonePermission())) return;
    setNoticeMessage(null);
    setFeedbackMessage(null);
    try {
      await wavRecorder.start((finishedRecording) => void evaluateRecording(finishedRecording));
    } catch (recordingError) {
      setNoticeMessage('Die Aufnahme konnte nicht starten. Versuch es gern noch einmal.');
      addDebugLogEntry({ cardName: 'Karte 1', usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  function handleContinue() {
    resetAttempts();
    setGuidedResult(null);
    setFeedbackMessage(null);
    setLastRecordingUri(null);
  }

  const recordingSecondsLabel = `${Math.round(wavRecorder.recordedMilliseconds / 1000)} s`;

  return (
    <PracticeCard cardTitle="1 · Nachsprechen" cardSubtitle="Hör zu und sprich den Satz nach.">
      {guidedResult && guidedResult.displayedWords.length > 0 ? (
        <WordHighlightRow displayedWords={guidedResult.displayedWords} />
      ) : (
        <Text style={sentenceStyles.referenceSentence}>{guidedReferenceSentence}</Text>
      )}
      <ButtonRow>
        <ActionButton buttonLabel="Anhören" onPress={() => speakFrench(guidedReferenceSentence)} />
        <ActionButton buttonLabel="Langsam anhören" onPress={() => speakFrench(guidedReferenceSentence, SLOW_SPEECH_RATE)} />
      </ButtonRow>
      <ActionButton
        buttonSize="big"
        buttonLabel={wavRecorder.isRecording ? `Fertig (${recordingSecondsLabel})` : isEvaluating ? 'Einen Moment …' : 'Sprechen'}
        isHighlighted={wavRecorder.isRecording}
        isBusy={isEvaluating}
        onPress={() => void handleSpeakButton()}
      />
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {feedbackMessage ? (
        <FeedbackPanel feedbackMessage={feedbackMessage} continueOfferMessage={continueOfferMessage} onContinue={handleContinue} />
      ) : null}
      {lastRecordingUri && !wavRecorder.isRecording ? (
        <ButtonRow>
          <ActionButton buttonLabel="Meine Aufnahme" onPress={() => playAudioFile(lastRecordingUri)} />
          <ActionButton buttonLabel="Modell anhören" onPress={() => speakFrench(guidedReferenceSentence, SLOW_SPEECH_RATE)} />
        </ButtonRow>
      ) : null}
    </PracticeCard>
  );
}
