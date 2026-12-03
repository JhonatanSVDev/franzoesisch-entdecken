import { useMemo, useState } from 'react';
import { Platform, Text } from 'react-native';
import { SLOW_SPEECH_RATE, speakFrench } from '../audio/audioPlayback';
import {
  describeRecognitionError,
  requestFrenchOfflineModelDownload,
  useDeviceSpeechRecognition,
  type RecognitionCapabilities,
} from '../audio/useDeviceSpeechRecognition';
import type { PracticeSentence } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { createFeedbackMessagePicker } from '../feedback/feedbackMessageBuilder';
import { useAttemptTracker } from '../feedback/useAttemptTracker';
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

/** Card 2 — same sentence, device speech recognition, word-by-word comparison. */
export function ScriptedOfflineCard({ practiceSentence }: { practiceSentence: PracticeSentence }) {
  const guidedReferenceSentence = practiceSentence.frenchSentence;
  const { uiLanguage, text, feedbackText } = useUiLanguage();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const { registerAttempt, resetAttempts, continueOfferMessage } = useAttemptTracker(feedbackText.continueOfferMessages);
  const pickFeedbackMessage = useMemo(() => createFeedbackMessagePicker(), []);

  const [guidedResult, setGuidedResult] = useState<GuidedSentenceResult | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);

  async function handleSpeakButton() {
    if (deviceRecognition.isListening) {
      deviceRecognition.stopListening();
      return;
    }
    setNoticeMessage(null);
    setFeedbackMessage(null);
    const recognitionOutcome = await deviceRecognition.listenOnce();
    addDebugLogEntry({
      cardName: 'Card 2 · guided offline',
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: recognitionOutcome,
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
      additionalInfo: { capabilities: deviceRecognition.capabilities },
    });

    const recognitionErrorDescription = describeRecognitionError(recognitionOutcome.errorCode, text);
    if (recognitionErrorDescription) {
      setNoticeMessage(recognitionErrorDescription);
      return;
    }
    setLastTranscript(recognitionOutcome.transcript);
    if (recognitionOutcome.transcript.trim() === '') {
      setGuidedResult(null);
      setFeedbackMessage(feedbackText.nothingHeardMessage);
      return;
    }
    const mappedResult = mapWordComparisonToResult(compareTranscriptWithReference(guidedReferenceSentence, recognitionOutcome.transcript));
    setGuidedResult(mappedResult);
    setFeedbackMessage(pickFeedbackMessage(mappedResult.resultType, mappedResult, uiLanguage));
    registerAttempt(mappedResult.resultType);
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
    resetAttempts();
    setGuidedResult(null);
    setFeedbackMessage(null);
    setLastTranscript(null);
  }

  const recognitionCapabilities = deviceRecognition.capabilities;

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
        <ActionButton buttonLabel={text.listen} onPress={() => speakFrench(guidedReferenceSentence)} />
        <ActionButton buttonLabel={text.listenSlowly} onPress={() => speakFrench(guidedReferenceSentence, SLOW_SPEECH_RATE)} />
      </ButtonRow>
      <ActionButton
        buttonSize="big"
        buttonLabel={deviceRecognition.isListening ? text.listeningFinish : text.speak}
        isHighlighted={deviceRecognition.isListening}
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
      {feedbackMessage ? (
        <FeedbackPanel
          feedbackMessage={feedbackMessage}
          continueOfferMessage={continueOfferMessage}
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
