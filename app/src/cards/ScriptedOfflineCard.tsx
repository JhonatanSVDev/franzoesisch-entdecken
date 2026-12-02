import { useMemo, useState } from 'react';
import { Platform, Text } from 'react-native';
import { SLOW_SPEECH_RATE, speakFrench } from '../audio/audioPlayback';
import {
  describeRecognitionErrorInGerman,
  requestFrenchOfflineModelDownload,
  useDeviceSpeechRecognition,
  type RecognitionCapabilities,
} from '../audio/useDeviceSpeechRecognition';
import { guidedReferenceSentence } from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { createFeedbackMessagePicker } from '../feedback/feedbackMessageBuilder';
import { nothingHeardMessage } from '../feedback/feedbackTemplates';
import { useAttemptTracker } from '../feedback/useAttemptTracker';
import { mapWordComparisonToResult, type GuidedSentenceResult } from '../scoring/resultMapping';
import { compareTranscriptWithReference } from '../scoring/wordComparison';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { WordHighlightRow } from '../ui/WordHighlightRow';
import { sentenceStyles } from './sentenceStyles';

export function describeRecognitionMode(recognitionCapabilities: RecognitionCapabilities | null): string {
  if (!recognitionCapabilities) return 'Erkennung wird geprüft …';
  switch (recognitionCapabilities.recognitionLocation) {
    case 'onDevice':
      return 'Erkennung: auf dem Gerät ✓ — funktioniert auch im Flugmodus.';
    case 'cloud':
      return 'Erkennung: über die Cloud (Google) — im Flugmodus nicht verfügbar. Lade das französische Offline-Paket, um offline zu üben.';
    default:
      return 'Auf diesem Gerät ist keine Spracherkennung verfügbar.';
  }
}

/** Card 2 — same sentence, device speech recognition, word-by-word comparison. */
export function ScriptedOfflineCard() {
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const { registerAttempt, resetAttempts, continueOfferMessage } = useAttemptTracker();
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
      cardName: 'Karte 2 · Nachsprechen offline',
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: recognitionOutcome,
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
      additionalInfo: { capabilities: deviceRecognition.capabilities },
    });

    const germanErrorDescription = describeRecognitionErrorInGerman(recognitionOutcome.errorCode);
    if (germanErrorDescription) {
      setNoticeMessage(germanErrorDescription);
      return;
    }
    setLastTranscript(recognitionOutcome.transcript);
    if (recognitionOutcome.transcript.trim() === '') {
      setGuidedResult(null);
      setFeedbackMessage(nothingHeardMessage);
      return;
    }
    const mappedResult = mapWordComparisonToResult(compareTranscriptWithReference(guidedReferenceSentence, recognitionOutcome.transcript));
    setGuidedResult(mappedResult);
    setFeedbackMessage(pickFeedbackMessage(mappedResult.resultType, mappedResult));
    registerAttempt(mappedResult.resultType);
  }

  async function handleDownloadOfflineModel() {
    const downloadStatus = await requestFrenchOfflineModelDownload();
    setNoticeMessage(
      downloadStatus === 'download_success'
        ? 'Das französische Offline-Paket ist installiert.'
        : downloadStatus.startsWith('error')
          ? 'Der Download konnte nicht starten. In den Android-Einstellungen unter „Spracherkennung" lässt sich Französisch auch manuell laden.'
          : 'Der Download wurde gestartet. Danach bitte „Erkennung prüfen" tippen.',
    );
    addDebugLogEntry({ cardName: 'Karte 2 · Offline-Paket', usedMode: 'offline', latencyMilliseconds: 0, succeeded: !downloadStatus.startsWith('error'), rawResponseBody: { downloadStatus }, errorText: null });
  }

  function handleContinue() {
    resetAttempts();
    setGuidedResult(null);
    setFeedbackMessage(null);
    setLastTranscript(null);
  }

  const recognitionCapabilities = deviceRecognition.capabilities;

  return (
    <PracticeCard cardTitle="2 · Nachsprechen (offline)" cardSubtitle="Gleicher Satz – mit der Spracherkennung des Handys.">
      {guidedResult ? (
        <WordHighlightRow displayedWords={guidedResult.displayedWords} />
      ) : (
        <Text style={sentenceStyles.referenceSentence}>{guidedReferenceSentence}</Text>
      )}
      <Text style={sentenceStyles.modeInfo}>{describeRecognitionMode(recognitionCapabilities)}</Text>
      <ButtonRow>
        <ActionButton buttonLabel="Anhören" onPress={() => speakFrench(guidedReferenceSentence)} />
        <ActionButton buttonLabel="Langsam anhören" onPress={() => speakFrench(guidedReferenceSentence, SLOW_SPEECH_RATE)} />
      </ButtonRow>
      <ActionButton
        buttonSize="big"
        buttonLabel={deviceRecognition.isListening ? 'Ich höre zu … (Fertig)' : 'Sprechen'}
        isHighlighted={deviceRecognition.isListening}
        isDisabled={recognitionCapabilities?.recognitionLocation === 'unavailable'}
        onPress={() => void handleSpeakButton()}
      />
      {lastTranscript ? (
        <Text style={sentenceStyles.transcriptLabel}>
          Verstanden: <Text style={sentenceStyles.transcript}>{lastTranscript}</Text>
        </Text>
      ) : null}
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {feedbackMessage ? (
        <FeedbackPanel feedbackMessage={feedbackMessage} continueOfferMessage={continueOfferMessage} onContinue={handleContinue} />
      ) : null}
      <ButtonRow>
        <ActionButton buttonLabel="Erkennung prüfen" onPress={() => void deviceRecognition.refreshCapabilities()} />
        {Platform.OS === 'android' && recognitionCapabilities?.recognitionLocation === 'cloud' ? (
          <ActionButton buttonLabel="Französisch offline laden" onPress={() => void handleDownloadOfflineModel()} />
        ) : null}
      </ButtonRow>
    </PracticeCard>
  );
}
