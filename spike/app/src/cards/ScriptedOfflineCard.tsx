import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { speakFrench } from '../audio/audioPlayback';
import {
  describeRecognitionError,
  requestFrenchOfflineModelDownload,
  useDeviceSpeechRecognition,
  type RecognitionCapabilities,
} from '../audio/useDeviceSpeechRecognition';
import { formatRecognitionEventLog } from '../audio/recognitionTranscript';
import { useAppConfig } from '../config/AppConfigContext';
import type { PracticeSentence } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { translateFeedbackForDebug } from '../feedback/feedbackTemplatesSpanishDebug';
import { chooseGuidedFeedback } from '../feedback/guidedFeedback';
import { useSentencePractice } from '../feedback/sentencePracticeStore';
import { useUiLanguage } from '../i18n/UiLanguageContext';
import type { UiTexts } from '../i18n/uiText';
import { mapWordComparisonToResult, type GuidedSentenceResult } from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { WordHighlightRow } from '../ui/WordHighlightRow';
import { sentenceStyles } from './sentenceStyles';

export function describeRecognitionMode(recognitionCapabilities: RecognitionCapabilities | null, text: UiTexts): string {
  if (!recognitionCapabilities) return text.recognitionChecking;
  switch (recognitionCapabilities.recognitionLocation) {
    case 'onDevice':
      return text.recognitionOnDevice;
    case 'cloud':
      return text.recognitionCloud;
    default:
      return text.recognitionUnavailable;
  }
}

interface DisplayedGuidedFeedback {
  message: string;
  templateNumber: number;
  showContinueButton: boolean;
}

/** Card 2 — same sentence, device speech recognition, word-by-word comparison (basic mode). */
export function ScriptedOfflineCard({ practiceSentence }: { practiceSentence: PracticeSentence }) {
  const guidedReferenceSentence = practiceSentence.frenchSentence;
  const { uiLanguage, text, learnerMessages } = useUiLanguage();
  const { appConfig, functionWordSet } = useAppConfig();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const { getPracticeState, registerAttempt, resetAttempts } = useSentencePractice();

  const [guidedResult, setGuidedResult] = useState<GuidedSentenceResult | null>(null);
  const [guidedFeedback, setGuidedFeedback] = useState<DisplayedGuidedFeedback | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);

  async function handleSpeakButton() {
    if (deviceRecognition.isListening) {
      deviceRecognition.stopListening();
      return;
    }
    setNoticeMessage(null);
    setGuidedFeedback(null);
    const recognitionOutcome = await deviceRecognition.listenOnce();

    const recognitionErrorDescription = describeRecognitionError(recognitionOutcome.errorCode, text);
    const debugInfo: Record<string, unknown> = {
      recognitionEvents: formatRecognitionEventLog(recognitionOutcome.eventLog),
      transcriptSource: recognitionOutcome.transcriptSource,
      peakVolume: recognitionOutcome.peakVolume,
      capabilities: deviceRecognition.capabilities,
    };
    const logAttempt = () =>
      addDebugLogEntry({
        cardName: 'Card 2 · guided offline',
        usedMode: 'offline',
        latencyMilliseconds: recognitionOutcome.millisecondsFromSpeechEndToResult ?? recognitionOutcome.latencyMilliseconds,
        succeeded: recognitionOutcome.errorCode === null,
        rawResponseBody: recognitionOutcome,
        errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
        additionalInfo: debugInfo,
      });

    if (recognitionErrorDescription) {
      logAttempt();
      setNoticeMessage(recognitionErrorDescription);
      return;
    }
    setLastTranscript(recognitionOutcome.transcript);
    if (recognitionOutcome.transcript.trim() === '') {
      logAttempt();
      setGuidedResult(null);
      setNoticeMessage(learnerMessages.nothingHeardMessage);
      return;
    }
    const mappedResult = mapWordComparisonToResult(
      compareTranscriptWithReference(guidedReferenceSentence, recognitionOutcome.transcript, appConfig.thresholds.offlineMaximumLevenshteinDistance),
      functionWordSet,
    );
    const practiceState = getPracticeState();
    const attemptNumber = practiceState.exerciseProgress.guidedOffline.attemptCount + 1;
    const selectedFeedback = chooseGuidedFeedback(
      mappedResult,
      'basicOffline',
      attemptNumber,
      practiceState.exerciseProgress.guidedOffline.lastTemplateNumber,
    );
    registerAttempt('guidedOffline', selectedFeedback.templateNumber, null);
    Object.assign(debugInfo, { attemptNumber, resultType: mappedResult.resultType, templateNumber: selectedFeedback.templateNumber });
    logAttempt();
    setGuidedResult(mappedResult);
    setGuidedFeedback(selectedFeedback);
  }

  async function handleDownloadOfflineModel() {
    const downloadStatus = await requestFrenchOfflineModelDownload();
    setNoticeMessage(
      downloadStatus === 'download_success'
        ? text.offlineDownloadSuccess
        : downloadStatus.startsWith('error')
          ? text.offlineDownloadFailed
          : text.offlineDownloadStarted,
    );
    addDebugLogEntry({
      cardName: 'Card 2 · offline model',
      usedMode: 'offline',
      latencyMilliseconds: 0,
      succeeded: !downloadStatus.startsWith('error'),
      rawResponseBody: { downloadStatus },
      errorText: null,
    });
  }

  function handleContinue() {
    resetAttempts('guidedOffline');
    setGuidedResult(null);
    setGuidedFeedback(null);
    setLastTranscript(null);
  }

  const recognitionCapabilities = deviceRecognition.capabilities;
  const speakButtonLabel = !deviceRecognition.isListening
    ? text.speak
    : deviceRecognition.isReadyToSpeak
      ? text.speakNow
      : text.preparingMicrophone;

  return (
    <PracticeCard cardTitle={text.card2Title} cardSubtitle={text.card2Subtitle}>
      {guidedResult ? (
        <WordHighlightRow displayedWords={guidedResult.displayedWords} />
      ) : (
        <Text style={sentenceStyles.referenceSentence}>{guidedReferenceSentence}</Text>
      )}
      {uiLanguage === 'es' ? <Text style={sentenceStyles.translation}>{practiceSentence.spanishTranslation}</Text> : null}
      <Text style={sentenceStyles.modeInfo}>{describeRecognitionMode(recognitionCapabilities, text)}</Text>
      <ButtonRow>
        <ActionButton buttonLabel={text.listen} onPress={() => void speakFrench(guidedReferenceSentence, 'normal')} />
        <ActionButton buttonLabel={text.listenSlowly} onPress={() => void speakFrench(guidedReferenceSentence, 'slow')} />
      </ButtonRow>
      <ActionButton
        buttonSize="big"
        buttonLabel={speakButtonLabel}
        isHighlighted={deviceRecognition.isReadyToSpeak}
        isDisabled={recognitionCapabilities?.recognitionLocation === 'unavailable'}
        onPress={() => void handleSpeakButton()}
      />
      {lastTranscript ? (
        <Text style={sentenceStyles.transcriptLabel}>
          {text.understoodLabel}
          <Text style={sentenceStyles.transcript}>{lastTranscript}</Text>
        </Text>
      ) : null}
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
      <ButtonRow>
        <ActionButton buttonLabel={text.checkRecognition} onPress={() => void deviceRecognition.refreshCapabilities()} />
        {Platform.OS === 'android' && recognitionCapabilities?.recognitionLocation === 'cloud' ? (
          <ActionButton buttonLabel={text.downloadFrenchOffline} onPress={() => void handleDownloadOfflineModel()} />
        ) : null}
      </ButtonRow>
    </PracticeCard>
  );
}
