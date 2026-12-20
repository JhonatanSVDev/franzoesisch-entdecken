/**
 * Device speech recognition (expo-speech-recognition) for the offline fallback.
 * On-device recognition needs Android 13+ and the French language pack; otherwise Android
 * sends the audio to Google's cloud recogniser, which fails in airplane mode.
 */
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import { MAXIMUM_RECORDING_MILLISECONDS } from './recordingLimits';
import { germanTexts } from '../i18n/de';
import { stopAllPlayback } from './audioPlayback';
import { releaseMicrophoneFromRecorder } from './microphoneOwnership';
import {
  selectRecognizedTranscript,
  shouldIgnoreRecognitionError,
  type RecognitionEventLogEntry,
  type RecognitionEventName,
  type RecognitionResultSnapshot,
  type TranscriptSource,
} from './recognitionTranscript';

const FRENCH_LOCALE = 'fr-FR';

/**
 * Test 3: with silence extras + a vibration at "start" the on-device recogniser returned "no-speech"
 * for almost everything. The recogniser now starts with the MINIMAL configuration; each improvement
 * can be switched back on here, one at a time, and checked with the event log in the debug panel.
 */
export const RECOGNITION_EXPERIMENTS = {
  /** Vibrate when the recogniser is ready. The motor noise reaches the microphone right as it calibrates. */
  vibrateWhenReady: false,
  /** Android RecognizerIntent silence extras (wait ~2 s of silence before finishing). */
  sendSilenceExtras: false,
};

const ANDROID_SILENCE_EXTRAS = {
  EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2000,
  EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 2000,
} as const;
const READY_VIBRATION_MILLISECONDS = 60;
/** Short pause after stopping playback/recording so the audio system has released the device. */
const AUDIO_RELEASE_PAUSE_MILLISECONDS = 150;

export type RecognitionLocation = 'onDevice' | 'cloud' | 'unavailable';

export interface RecognitionCapabilities {
  recognitionLocation: RecognitionLocation;
  recognitionServicePackage: string;
  frenchModelInstalled: boolean;
  details: string;
}

export interface DeviceRecognitionOutcome {
  transcript: string;
  /** 'final' = final result, 'interim' = last interim result used because no final one arrived. */
  transcriptSource: TranscriptSource;
  errorCode: string | null;
  errorMessage: string | null;
  recognitionLocation: RecognitionLocation;
  /** From tapping the button to the end of recognition. */
  latencyMilliseconds: number;
  /** From tapping the button until the recogniser was ready ("Jetzt sprechen"). */
  millisecondsUntilReady: number | null;
  /** From the end of speech (speechend) until the end of recognition: the real offline latency. */
  millisecondsFromSpeechEndToResult: number | null;
  /** Loudest microphone level the recogniser reported (RMS dB, about -2 … 10). Below ~2 = the mic heard silence. */
  peakVolume: number | null;
  /** Every recogniser event with its time, for the debug panel. */
  eventLog: RecognitionEventLogEntry[];
  usedExperiments: typeof RECOGNITION_EXPERIMENTS;
}

export async function detectRecognitionCapabilities(): Promise<RecognitionCapabilities> {
  try {
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      return { recognitionLocation: 'unavailable', recognitionServicePackage: '-', frenchModelInstalled: false, details: 'No speech recognition service on this device' };
    }
    const recognitionServicePackage =
      Platform.OS === 'android' ? ExpoSpeechRecognitionModule.getDefaultRecognitionService().packageName : 'ios';
    const supportsOnDevice = ExpoSpeechRecognitionModule.supportsOnDeviceRecognition();
    let installedLocales: string[] = [];
    try {
      installedLocales = (await ExpoSpeechRecognitionModule.getSupportedLocales({})).installedLocales;
    } catch {
      installedLocales = []; // Android ≤ 12 cannot list locales
    }
    const frenchModelInstalled = installedLocales.some((installedLocale) => installedLocale.toLowerCase().startsWith('fr'));
    const recognitionLocation: RecognitionLocation = supportsOnDevice && frenchModelInstalled ? 'onDevice' : 'cloud';
    return {
      recognitionLocation,
      recognitionServicePackage,
      frenchModelInstalled,
      details: `on-device supported: ${supportsOnDevice}; installed: ${installedLocales.join(', ') || '—'}`,
    };
  } catch (capabilityError) {
    return { recognitionLocation: 'unavailable', recognitionServicePackage: '-', frenchModelInstalled: false, details: String(capabilityError) };
  }
}

export async function requestFrenchOfflineModelDownload(): Promise<string> {
  try {
    const downloadResult = await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale: FRENCH_LOCALE });
    return downloadResult.status;
  } catch (downloadError) {
    return `error: ${String(downloadError)}`;
  }
}

function waitFor(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Single-utterance French recognition with a promise-style API. "Fertig" calls stop(), never abort(). */
export function useDeviceSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  /** true only after the recogniser emitted "start" (onReadyForSpeech): then the learner may speak. */
  const [isReadyToSpeak, setIsReadyToSpeak] = useState(false);
  const [capabilities, setCapabilities] = useState<RecognitionCapabilities | null>(null);
  const capabilitiesRef = useRef<RecognitionCapabilities | null>(null);

  const listeningStartTimeRef = useRef(0);
  const readyTimeRef = useRef<number | null>(null);
  const speechEndTimeRef = useRef<number | null>(null);
  const peakVolumeRef = useRef<number | null>(null);
  const receivedResultsRef = useRef<RecognitionResultSnapshot[]>([]);
  const eventLogRef = useRef<RecognitionEventLogEntry[]>([]);
  const errorRef = useRef<{ errorCode: string; errorMessage: string } | null>(null);
  const resolveOutcomeRef = useRef<((recognitionOutcome: DeviceRecognitionOutcome) => void) | null>(null);
  const safetyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maximumListeningMillisecondsRef = useRef(MAXIMUM_RECORDING_MILLISECONDS);

  const logEvent = useCallback((eventName: RecognitionEventName, detail?: string) => {
    if (!resolveOutcomeRef.current) return; // not our session (e.g. another card's recogniser)
    eventLogRef.current.push({ eventName, millisecondsSinceStart: Date.now() - listeningStartTimeRef.current, detail });
  }, []);

  const refreshCapabilities = useCallback(async () => {
    const detectedCapabilities = await detectRecognitionCapabilities();
    capabilitiesRef.current = detectedCapabilities;
    setCapabilities(detectedCapabilities);
    return detectedCapabilities;
  }, []);

  useEffect(() => {
    let isStillMounted = true;
    detectRecognitionCapabilities().then((detectedCapabilities) => {
      if (!isStillMounted) return;
      capabilitiesRef.current = detectedCapabilities;
      setCapabilities(detectedCapabilities);
    });
    return () => {
      isStillMounted = false;
    };
  }, []);

  useSpeechRecognitionEvent('start', () => {
    if (!resolveOutcomeRef.current) return;
    logEvent('start');
    if (readyTimeRef.current !== null) return;
    readyTimeRef.current = Date.now();
    setIsReadyToSpeak(true);
    if (RECOGNITION_EXPERIMENTS.vibrateWhenReady) Vibration.vibrate(READY_VIBRATION_MILLISECONDS);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);
    safetyTimeoutRef.current = setTimeout(() => {
      logEvent('safety-timeout');
      ExpoSpeechRecognitionModule.stop();
    }, maximumListeningMillisecondsRef.current);
  });
  useSpeechRecognitionEvent('audiostart', () => logEvent('audiostart'));
  useSpeechRecognitionEvent('speechstart', () => logEvent('speechstart'));
  useSpeechRecognitionEvent('speechend', () => {
    if (!resolveOutcomeRef.current) return;
    speechEndTimeRef.current = Date.now();
    logEvent('speechend');
  });
  useSpeechRecognitionEvent('volumechange', (volumeEvent) => {
    if (!resolveOutcomeRef.current) return;
    if (peakVolumeRef.current === null || volumeEvent.value > peakVolumeRef.current) peakVolumeRef.current = volumeEvent.value;
  });
  useSpeechRecognitionEvent('result', (resultEvent) => {
    if (!resolveOutcomeRef.current) return;
    const bestTranscript = resultEvent.results[0]?.transcript ?? '';
    receivedResultsRef.current.push({ transcript: bestTranscript, isFinal: resultEvent.isFinal });
    logEvent('result', `${resultEvent.isFinal ? 'final' : 'interim'} «${bestTranscript}»`);
  });
  useSpeechRecognitionEvent('nomatch', () => logEvent('nomatch'));
  useSpeechRecognitionEvent('error', (errorEvent) => {
    if (!resolveOutcomeRef.current) return;
    errorRef.current = { errorCode: errorEvent.error, errorMessage: errorEvent.message };
    logEvent('error', `${errorEvent.error}: ${errorEvent.message}`);
  });
  useSpeechRecognitionEvent('end', () => {
    const resolveOutcome = resolveOutcomeRef.current;
    if (!resolveOutcome) return;
    logEvent('end');
    const endTime = Date.now();
    resolveOutcomeRef.current = null;
    setIsListening(false);
    setIsReadyToSpeak(false);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    const selectedTranscript = selectRecognizedTranscript(receivedResultsRef.current);
    const recognitionError = shouldIgnoreRecognitionError(errorRef.current?.errorCode ?? null, selectedTranscript) ? null : errorRef.current;
    resolveOutcome({
      transcript: selectedTranscript.transcript,
      transcriptSource: selectedTranscript.transcriptSource,
      errorCode: recognitionError?.errorCode ?? null,
      errorMessage: recognitionError?.errorMessage ?? null,
      recognitionLocation: capabilitiesRef.current?.recognitionLocation ?? 'unavailable',
      latencyMilliseconds: endTime - listeningStartTimeRef.current,
      millisecondsUntilReady: readyTimeRef.current === null ? null : readyTimeRef.current - listeningStartTimeRef.current,
      millisecondsFromSpeechEndToResult: speechEndTimeRef.current === null ? null : endTime - speechEndTimeRef.current,
      peakVolume: peakVolumeRef.current === null ? null : Math.round(peakVolumeRef.current * 10) / 10,
      eventLog: eventLogRef.current,
      usedExperiments: { ...RECOGNITION_EXPERIMENTS },
    });
  });

  /** Resolves after the recogniser ends (silence detected, stop() pressed, or 15 s / the given maximum). */
  const listenOnce = useCallback(async (maximumListeningMilliseconds: number = MAXIMUM_RECORDING_MILLISECONDS): Promise<DeviceRecognitionOutcome> => {
    const preparationStartTime = Date.now();
    maximumListeningMillisecondsRef.current = maximumListeningMilliseconds;
    // Nothing else may hold the microphone or play sound while the recogniser starts.
    stopAllPlayback();
    const recorderWasStopped = await releaseMicrophoneFromRecorder();
    await waitFor(AUDIO_RELEASE_PAUSE_MILLISECONDS);

    const currentCapabilities = capabilitiesRef.current ?? (await refreshCapabilities());
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      return {
        transcript: '',
        transcriptSource: 'none',
        errorCode: 'not-allowed',
        errorMessage: 'Microphone permission denied',
        recognitionLocation: currentCapabilities.recognitionLocation,
        latencyMilliseconds: 0,
        millisecondsUntilReady: null,
        millisecondsFromSpeechEndToResult: null,
        peakVolume: null,
        eventLog: [],
        usedExperiments: { ...RECOGNITION_EXPERIMENTS },
      };
    }
    receivedResultsRef.current = [];
    errorRef.current = null;
    readyTimeRef.current = null;
    speechEndTimeRef.current = null;
    peakVolumeRef.current = null;
    eventLogRef.current = [
      {
        eventName: 'prepared',
        millisecondsSinceStart: 0,
        detail: `preparation ${Date.now() - preparationStartTime} ms (playback stopped${recorderWasStopped ? ', WAV recorder stopped' : ''})`,
      },
    ];
    listeningStartTimeRef.current = Date.now();

    return new Promise<DeviceRecognitionOutcome>((resolve) => {
      resolveOutcomeRef.current = resolve;
      setIsListening(true);
      ExpoSpeechRecognitionModule.start({
        lang: FRENCH_LOCALE,
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
        requiresOnDeviceRecognition: currentCapabilities.recognitionLocation === 'onDevice',
        volumeChangeEventOptions: { enabled: true, intervalMillis: 200 },
        ...(RECOGNITION_EXPERIMENTS.sendSilenceExtras ? { androidIntentOptions: ANDROID_SILENCE_EXTRAS } : {}),
      });
      // Fallback limit in case "start" never arrives; replaced by the real limit once ready.
      safetyTimeoutRef.current = setTimeout(() => {
        logEvent('safety-timeout');
        ExpoSpeechRecognitionModule.stop();
      }, maximumListeningMilliseconds + 5000);
    });
  }, [logEvent, refreshCapabilities]);

  const stopListening = useCallback(() => {
    logEvent('stop-requested', 'Fertig → stop()');
    ExpoSpeechRecognitionModule.stop();
  }, [logEvent]);

  return { listenOnce, stopListening, isListening, isReadyToSpeak, capabilities, refreshCapabilities };
}

/** Friendly, non-technical German explanation of recogniser error codes. */
export function describeRecognitionError(errorCode: string | null): string | null {
  const text = germanTexts.recognition;
  switch (errorCode) {
    case null:
    case 'no-speech':
    case 'speech-timeout':
    case 'aborted':
      return null; // handled as "nothing heard" or a deliberate stop
    case 'network':
      return text.errorNetwork;
    case 'language-not-supported':
      return text.errorLanguageMissing;
    case 'not-allowed':
      return text.errorNotAllowed;
    default:
      return text.errorGeneric;
  }
}