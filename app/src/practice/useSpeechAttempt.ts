/**
 * One spoken attempt, whatever the connection (PRD 6.5 — the lesson works the same in every mode):
 * - online: WAV 16 kHz mono (spike recorder) → the exercise sends it to the Worker (Azure);
 * - offline: the phone's speech recogniser (spike configuration, unchanged) → transcript;
 * - recordOnly: no recogniser either → the learner records and compares by ear.
 * The mode starts as online when the Worker is configured and the phone has internet, and falls
 * back to offline as soon as a request fails for network reasons.
 */
import * as Network from 'expo-network';
import { useCallback, useState } from 'react';
import { isWorkerConfigured } from '../api/workerClient';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { describeRecognitionError, useDeviceSpeechRecognition, type DeviceRecognitionOutcome } from '../audio/useDeviceSpeechRecognition';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import { MAXIMUM_RECORDING_MILLISECONDS } from '../audio/recordingLimits';
import { useDebugLog } from '../debug/debugLog';
import { formatRecognitionEventLog } from '../audio/recognitionTranscript';
import { germanTexts } from '../i18n/de';
import { useSpeakingUnavailableListener } from './PracticeContext';

export type CaptureMode = 'online' | 'offline' | 'recordOnly';

export type CapturedAttempt =
  | { captureMode: 'online' | 'recordOnly'; recording: FinishedWavRecording }
  | { captureMode: 'offline'; transcript: string; recognitionOutcome: DeviceRecognitionOutcome };

export async function hasInternetConnection(): Promise<boolean> {
  try {
    const networkState = await Network.getNetworkStateAsync();
    return networkState.isConnected === true && networkState.isInternetReachable !== false;
  } catch {
    return true; // unknown: try online, the request itself will tell
  }
}

/** What an exercise may do while evaluating an attempt. */
export interface AttemptControls {
  /** The Worker could not be reached or failed: the next attempt uses the phone's recogniser. */
  switchToOffline: (reasonMessage: string) => void;
  showNotice: (noticeMessage: string) => void;
}

export type AttemptEvaluator = (capturedAttempt: CapturedAttempt, attemptControls: AttemptControls) => Promise<void>;

export interface SpeechAttemptOptions {
  /** Longer than the usual 15 s only for «Lies deine Rede vor!» (READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS). */
  maximumRecordingMilliseconds?: number;
}

export function useSpeechAttempt(exerciseLabel: string, evaluateAttempt: AttemptEvaluator, speechAttemptOptions: SpeechAttemptOptions = {}) {
  const maximumRecordingMilliseconds = speechAttemptOptions.maximumRecordingMilliseconds ?? MAXIMUM_RECORDING_MILLISECONDS;
  const wavRecorder = useWavRecorder();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();
  const onSpeakingUnavailable = useSpeakingUnavailableListener();
  const [preferredMode, setPreferredMode] = useState<'online' | 'offline'>(isWorkerConfigured() ? 'online' : 'offline');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastRecordingUri, setLastRecordingUri] = useState<string | null>(null);

  const recognitionUnavailable = deviceRecognition.capabilities?.recognitionLocation === 'unavailable';

  const runEvaluation = useCallback(
    async (capturedAttempt: CapturedAttempt) => {
      setIsEvaluating(true);
      try {
        await evaluateAttempt(capturedAttempt, {
          switchToOffline: (reasonMessage) => {
            setPreferredMode('offline');
            setNoticeMessage(reasonMessage);
            onSpeakingUnavailable?.();
          },
          showNotice: setNoticeMessage,
        });
        // Nobody judges this recording: listening to it herself is the whole exercise.
        if (capturedAttempt.captureMode === 'recordOnly') onSpeakingUnavailable?.();
      } finally {
        setIsEvaluating(false);
      }
    },
    [evaluateAttempt, onSpeakingUnavailable],
  );

  async function startOfflineAttempt() {
    const recognitionOutcome = await deviceRecognition.listenOnce(maximumRecordingMilliseconds);
    addDebugLogEntry({
      cardName: `${exerciseLabel} · offline`,
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.millisecondsFromSpeechEndToResult ?? recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: { transcript: recognitionOutcome.transcript, transcriptSource: recognitionOutcome.transcriptSource },
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
      additionalInfo: {
        recognitionEvents: formatRecognitionEventLog(recognitionOutcome.eventLog),
        peakVolume: recognitionOutcome.peakVolume,
        recognitionLocation: recognitionOutcome.recognitionLocation,
      },
    });
    const recognitionErrorMessage = describeRecognitionError(recognitionOutcome.errorCode);
    if (recognitionErrorMessage) {
      setNoticeMessage(recognitionErrorMessage);
      onSpeakingUnavailable?.();
      return;
    }
    if (recognitionOutcome.transcript.trim() === '') {
      setNoticeMessage(germanTexts.speaking.nothingHeard);
      return;
    }
    await runEvaluation({ captureMode: 'offline', transcript: recognitionOutcome.transcript.trim(), recognitionOutcome });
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
    if (!(await ensureMicrophonePermission())) {
      onSpeakingUnavailable?.();
      return;
    }

    let captureMode: CaptureMode = preferredMode;
    if (captureMode === 'online' && !(await hasInternetConnection())) {
      captureMode = 'offline';
      setPreferredMode('offline');
    }
    if (captureMode === 'offline' && recognitionUnavailable) captureMode = isWorkerConfigured() ? 'online' : 'recordOnly';

    if (captureMode === 'offline') {
      await startOfflineAttempt();
      return;
    }
    try {
      await wavRecorder.start((finishedRecording) => {
        setLastRecordingUri(finishedRecording.fileUri);
        void runEvaluation({ captureMode: captureMode === 'recordOnly' ? 'recordOnly' : 'online', recording: finishedRecording });
      }, maximumRecordingMilliseconds);
    } catch (recordingError) {
      setNoticeMessage(germanTexts.speaking.recordingCouldNotStart);
      onSpeakingUnavailable?.();
      addDebugLogEntry({ cardName: exerciseLabel, usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  const text = germanTexts.speaking;
  const speakButtonLabel = wavRecorder.isRecording
    ? text.finishRecording(Math.round(wavRecorder.recordedMilliseconds / 1000))
    : deviceRecognition.isListening
      ? deviceRecognition.isReadyToSpeak
        ? text.speakNow
        : text.preparingMicrophone
      : isEvaluating
        ? text.oneMoment
        : text.speak;

  return {
    preferredMode,
    handleSpeakButton,
    speakButtonLabel,
    isCapturing: wavRecorder.isRecording || deviceRecognition.isListening,
    isHighlighted: wavRecorder.isRecording || deviceRecognition.isReadyToSpeak,
    isEvaluating,
    noticeMessage,
    lastRecordingUri,
    recognitionLocation: deviceRecognition.capabilities?.recognitionLocation ?? null,
  };
}
