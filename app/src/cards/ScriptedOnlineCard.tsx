import { useState } from 'react';
import { Text } from 'react-native';
import { assessScriptedPronunciation } from '../api/workerClient';
import { playAudioFile, speakFrench, type SpokenAudioInfo } from '../audio/audioPlayback';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import { getSentenceCalibration, saveCalibrationAttempt } from '../calibration/calibrationStore';
import { useAppConfig } from '../config/AppConfigContext';
import type { PracticeSentence } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { translateFeedbackForDebug } from '../feedback/feedbackTemplatesSpanishDebug';
import { chooseGuidedFeedback } from '../feedback/guidedFeedback';
import { useSentencePractice } from '../feedback/sentencePracticeStore';
import { useUiLanguage } from '../i18n/UiLanguageContext';
import { toAttemptWordRecords } from '../scoring/attemptHistory';
import { buildReferenceCalibration } from '../scoring/referenceCalibration';
import { mapPronunciationToResult, type GuidedSentenceResult } from '../scoring/resultMapping';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { CalibrationPanel } from '../ui/CalibrationPanel';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { WordHighlightRow } from '../ui/WordHighlightRow';
import { sentenceStyles } from './sentenceStyles';

interface DisplayedGuidedFeedback {
  message: string;
  templateNumber: number;
  showContinueButton: boolean;
}

/** Card 1 — guided sentence, detailed online pronunciation assessment (Azure via Worker). */
export function ScriptedOnlineCard({ practiceSentence }: { practiceSentence: PracticeSentence }) {
  const guidedReferenceSentence = practiceSentence.frenchSentence;
  const { uiLanguage, text, learnerMessages } = useUiLanguage();
  const { appConfig, functionWordSet } = useAppConfig();
  const wavRecorder = useWavRecorder();
  const { addDebugLogEntry } = useDebugLog();
  const { getPracticeState, registerAttempt, resetAttempts } = useSentencePractice();

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [guidedResult, setGuidedResult] = useState<GuidedSentenceResult | null>(null);
  const [guidedFeedback, setGuidedFeedback] = useState<DisplayedGuidedFeedback | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastRecordingUri, setLastRecordingUri] = useState<string | null>(null);

  function logModelAudio(spokenAudioInfo: SpokenAudioInfo) {
    addDebugLogEntry({
      cardName: 'Card 1 · model audio',
      usedMode: spokenAudioInfo.audioSource === 'azureNeural' ? 'online' : 'offline',
      latencyMilliseconds: spokenAudioInfo.latencyMilliseconds,
      succeeded: spokenAudioInfo.audioSource === 'azureNeural',
      rawResponseBody: spokenAudioInfo,
      errorText: spokenAudioInfo.fallbackReason,
    });
  }

  function playModel(speechSpeed: 'normal' | 'slow', textToSpeak = guidedReferenceSentence) {
    void speakFrench(textToSpeak, speechSpeed, 'narrator').then(logModelAudio);
  }

  async function evaluateRecording(finishedRecording: FinishedWavRecording) {
    setIsEvaluating(true);
    setLastRecordingUri(finishedRecording.fileUri);
    const assessmentOutcome = await assessScriptedPronunciation(finishedRecording.fileUri, guidedReferenceSentence);
    setIsEvaluating(false);

    const debugInfo: Record<string, unknown> = {
      recordedMs: finishedRecording.durationMilliseconds,
      recorderFormat: `${finishedRecording.sampleRateHz} Hz / ${finishedRecording.channelCount} ch / ${finishedRecording.bitDepth} bit`,
      autoStoppedAt15s: finishedRecording.stoppedBecauseOfMaximumDuration,
    };
    const logAttempt = () =>
      addDebugLogEntry({
        cardName: 'Card 1 · guided online',
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
        additionalInfo: debugInfo,
      });

    if (!assessmentOutcome.succeeded) {
      logAttempt();
      setNoticeMessage(learnerMessages.onlineCheckUnavailableMessage);
      return;
    }
    const { responseBody } = assessmentOutcome;
    if (responseBody.recognitionStatus !== 'Success' || responseBody.words.length === 0) {
      logAttempt();
      setGuidedResult(null);
      setGuidedFeedback(null);
      setNoticeMessage(learnerMessages.nothingHeardMessage);
      return; // not counted as an attempt
    }

    const practiceState = getPracticeState();
    const sentenceCalibration = await getSentenceCalibration(guidedReferenceSentence);
    const mappedResult = mapPronunciationToResult(responseBody.words, {
      thresholds: appConfig.thresholds,
      functionWordSet,
      previousAttempts: practiceState.onlineAttemptHistory,
      referenceCalibration: sentenceCalibration.referenceAssessment ? buildReferenceCalibration(sentenceCalibration.referenceAssessment.words) : null,
    });
    const attemptNumber = practiceState.exerciseProgress.guidedOnline.attemptCount + 1;
    const selectedFeedback = chooseGuidedFeedback(
      mappedResult,
      'detailedOnline',
      attemptNumber,
      practiceState.exerciseProgress.guidedOnline.lastTemplateNumber,
    );
    registerAttempt('guidedOnline', selectedFeedback.templateNumber, toAttemptWordRecords(responseBody.words));
    void saveCalibrationAttempt(guidedReferenceSentence, {
      assessedAt: new Date().toISOString(),
      phonemeDetailAvailable: responseBody.phonemeDetailAvailable ?? false,
      transcript: responseBody.transcript,
      words: responseBody.words,
    });

    Object.assign(debugInfo, {
      attemptNumber,
      resultType: mappedResult.resultType,
      contentMeanAccuracy: mappedResult.contentMeanAccuracy,
      flaggedContentWords: mappedResult.flaggedContentWordCount,
      templateNumber: selectedFeedback.templateNumber,
      usedReferenceCalibration: Boolean(sentenceCalibration.referenceAssessment),
    });
    logAttempt();
    setNoticeMessage(null);
    setGuidedResult(mappedResult);
    setGuidedFeedback(selectedFeedback);
  }

  async function handleSpeakButton() {
    if (wavRecorder.isRecording) {
      await wavRecorder.stop();
      return;
    }
    if (!(await ensureMicrophonePermission(text))) return;
    setNoticeMessage(null);
    setGuidedFeedback(null);
    try {
      await wavRecorder.start((finishedRecording) => void evaluateRecording(finishedRecording));
    } catch (recordingError) {
      setNoticeMessage(text.recordingCouldNotStart);
      addDebugLogEntry({ cardName: 'Card 1', usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  function handleContinue() {
    resetAttempts('guidedOnline');
    setGuidedResult(null);
    setGuidedFeedback(null);
    setLastRecordingUri(null);
  }

  const speakButtonLabel = wavRecorder.isRecording
    ? text.finishRecording(Math.round(wavRecorder.recordedMilliseconds / 1000))
    : isEvaluating
      ? text.oneMoment
      : text.speak;
  const wordToImprove = guidedFeedback && !guidedFeedback.showContinueButton ? guidedResult?.wordToImprove : null;

  return (
    <PracticeCard cardTitle={text.card1Title} cardSubtitle={text.card1Subtitle}>
      {guidedResult && guidedResult.displayedWords.length > 0 ? (
        <WordHighlightRow displayedWords={guidedResult.displayedWords} />
      ) : (
        <Text style={sentenceStyles.referenceSentence}>{guidedReferenceSentence}</Text>
      )}
      {uiLanguage === 'es' ? <Text style={sentenceStyles.translation}>{practiceSentence.spanishTranslation}</Text> : null}
      <ButtonRow>
        <ActionButton buttonLabel={text.listen} onPress={() => playModel('normal')} />
        <ActionButton buttonLabel={text.listenSlowly} onPress={() => playModel('slow')} />
      </ButtonRow>
      <ActionButton
        buttonSize="big"
        buttonLabel={speakButtonLabel}
        isHighlighted={wavRecorder.isRecording}
        isBusy={isEvaluating}
        onPress={() => void handleSpeakButton()}
      />
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {guidedFeedback ? (
        <FeedbackPanel
          feedbackMessage={guidedFeedback.message}
          debugTranslation={
            uiLanguage === 'es' ? `${text.debugTranslationLabel}${translateFeedbackForDebug(guidedFeedback.templateNumber, guidedFeedback.message) ?? '—'}` : null
          }
          showContinueButton={guidedFeedback.showContinueButton}
          continueButtonLabel={text.continueButton}
          onContinue={handleContinue}
        />
      ) : null}
      {lastRecordingUri && !wavRecorder.isRecording ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} onPress={() => playAudioFile(lastRecordingUri)} />
          <ActionButton buttonLabel={text.listenToModel} onPress={() => playModel('slow')} />
          {wordToImprove ? <ActionButton buttonLabel={text.listenToWord(wordToImprove)} onPress={() => playModel('slow', wordToImprove)} /> : null}
        </ButtonRow>
      ) : null}
      <CalibrationPanel frenchSentence={guidedReferenceSentence} />
    </PracticeCard>
  );
}
