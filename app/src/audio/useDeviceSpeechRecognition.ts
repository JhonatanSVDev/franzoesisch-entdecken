/**
 * Device speech recognition (expo-speech-recognition) for the offline fallback.
 * On-device recognition needs Android 13+ and the French language pack; otherwise Android
 * sends the audio to Google's cloud recogniser, which fails in airplane mode.
 */
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import { maximumRecordingMilliseconds } from '../content/spikeContent';
import type { UiTexts } from '../i18n/uiText';
import { stopAllPlayback } from './audioPlayback';

const FRENCH_LOCALE = 'fr-FR';

/**
 * Android RecognizerIntent extras (test 2: the recogniser cut sentence starts and ended too early):
 * wait ~2 s of silence before finishing and never finish within the first 3 s. Google's on-device
 * recogniser may ignore some of them; that is why we also wait for the "start" event before
 * telling the learner to speak.
 */
export const ANDROID_SILENCE_OPTIONS = {
  EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2000,
  EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 2000,
  EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 3000,
} as const;
const READY_VIBRATION_MILLISECONDS = 60;

export type RecognitionLocation = 'onDevice' | 'cloud' | 'unavailable';

export interface RecognitionCapabilities {
  recognitionLocation: RecognitionLocation;
  recognitionServicePackage: string;
  frenchModelInstalled: boolean;
  details: string;
}

export interface DeviceRecognitionOutcome {
  transcript: string;
  errorCode: string | null;
  errorMessage: string | null;
  recognitionLocation: RecognitionLocation;
  /** From tapping the button to the end of recognition. */
  latencyMilliseconds: number;
  /** From tapping the button until the recogniser was ready ("Jetzt sprechen"). */
  millisecondsUntilReady: number | null;
  /** From the end of speech (speechend) until the final result: the real offline latency. */
  millisecondsFromSpeechEndToResult: number | null;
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

/** Single-utterance French recognition with a promise-style API. */
export function useDeviceSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  /** true only after the recogniser emitted "start": then the learner may speak. */
  const [isReadyToSpeak, setIsReadyToSpeak] = useState(false);
  const readyTimeRef = useRef<number | null>(null);
  const speechEndTimeRef = useRef<number | null>(null);
  const [capabilities, setCapabilities] = useState<RecognitionCapabilities | null>(null);
  const finalTranscriptRef = useRef('');
  const errorRef = useRef<{ errorCode: string; errorMessage: string } | null>(null);
  const resolveOutcomeRef = useRef<((recognitionOutcome: DeviceRecognitionOutcome) => void) | null>(null);
  const listeningStartTimeRef = useRef(0);
  const safetyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const capabilitiesRef = useRef<RecognitionCapabilities | null>(null);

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

  const markReadyToSpeak = useCallback(() => {
    if (readyTimeRef.current !== null || !resolveOutcomeRef.current) return;
    readyTimeRef.current = Date.now();
    setIsReadyToSpeak(true);
    Vibration.vibrate(READY_VIBRATION_MILLISECONDS);
    // The 15 s safety limit counts from the moment the learner may speak.
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);
    safetyTimeoutRef.current = setTimeout(() => ExpoSpeechRecognitionModule.stop(), maximumRecordingMilliseconds);
  }, []);

  useSpeechRecognitionEvent('start', markReadyToSpeak);
  useSpeechRecognitionEvent('audiostart', markReadyToSpeak);
  useSpeechRecognitionEvent('speechend', () => {
    speechEndTimeRef.current = Date.now();
  });
  useSpeechRecognitionEvent('result', (resultEvent) => {
    const bestTranscript = resultEvent.results[0]?.transcript ?? '';
    if (resultEvent.isFinal) finalTranscriptRef.current = `${finalTranscriptRef.current} ${bestTranscript}`.trim();
  });
  useSpeechRecognitionEvent('error', (errorEvent) => {
    errorRef.current = { errorCode: errorEvent.error, errorMessage: errorEvent.message };
  });
  useSpeechRecognitionEvent('end', () => {
    const endTime = Date.now();
    setIsListening(false);
    setIsReadyToSpeak(false);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);
    const resolveOutcome = resolveOutcomeRef.current;
    resolveOutcomeRef.current = null;
    resolveOutcome?.({
      transcript: finalTranscriptRef.current,
      errorCode: errorRef.current?.errorCode ?? null,
      errorMessage: errorRef.current?.errorMessage ?? null,
      recognitionLocation: capabilitiesRef.current?.recognitionLocation ?? 'unavailable',
      latencyMilliseconds: endTime - listeningStartTimeRef.current,
      millisecondsUntilReady: readyTimeRef.current === null ? null : readyTimeRef.current - listeningStartTimeRef.current,
      millisecondsFromSpeechEndToResult: speechEndTimeRef.current === null ? null : endTime - speechEndTimeRef.current,
    });
  });

  /** Resolves after the recogniser ends (silence detected, stop() pressed, or 15 s). */
  const listenOnce = useCallback(async (): Promise<DeviceRecognitionOutcome> => {
    stopAllPlayback();
    const currentCapabilities = capabilitiesRef.current ?? (await refreshCapabilities());
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      return {
        transcript: '',
        errorCode: 'not-allowed',
        errorMessage: 'Microphone permission denied',
        recognitionLocation: currentCapabilities.recognitionLocation,
        latencyMilliseconds: 0,
        millisecondsUntilReady: null,
        millisecondsFromSpeechEndToResult: null,
      };
    }
    finalTranscriptRef.current = '';
    errorRef.current = null;
    readyTimeRef.current = null;
    speechEndTimeRef.current = null;
    listeningStartTimeRef.current = Date.now();

    return new Promise<DeviceRecognitionOutcome>((resolve) => {
      resolveOutcomeRef.current = resolve;
      setIsListening(true);
      ExpoSpeechRecognitionModule.start({
        lang: FRENCH_LOCALE,
        interimResults: false,
        maxAlternatives: 1,
        continuous: false,
        requiresOnDeviceRecognition: currentCapabilities.recognitionLocation === 'onDevice',
        androidIntentOptions: ANDROID_SILENCE_OPTIONS,
      });
      // Fallback limit in case "start" never arrives; replaced by the 15 s limit once ready.
      safetyTimeoutRef.current = setTimeout(() => ExpoSpeechRecognitionModule.stop(), maximumRecordingMilliseconds + 5000);
    });
  }, [refreshCapabilities]);

  const stopListening = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

  return { listenOnce, stopListening, isListening, isReadyToSpeak, capabilities, refreshCapabilities };
}

/** Friendly, non-technical explanation of recogniser error codes in the interface language. */
export function describeRecognitionError(errorCode: string | null, text: UiTexts): string | null {
  switch (errorCode) {
    case null:
    case 'no-speech':
    case 'speech-timeout':
    case 'aborted':
      return null; // handled as "nothing heard" or a deliberate stop
    case 'network':
      return text.recognitionErrorNetwork;
    case 'language-not-supported':
      return text.recognitionErrorLanguageMissing;
    case 'not-allowed':
      return text.recognitionErrorNotAllowed;
    default:
      return text.recognitionErrorGeneric;
  }
}