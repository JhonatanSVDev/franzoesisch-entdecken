/**
 * Device speech recognition (expo-speech-recognition) for the offline fallback.
 * On-device recognition needs Android 13+ and the French language pack; otherwise Android
 * sends the audio to Google's cloud recogniser, which fails in airplane mode.
 */
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { maximumRecordingMilliseconds } from '../content/spikeContent';
import type { UiTexts } from '../i18n/uiText';
import { stopAllPlayback } from './audioPlayback';

const FRENCH_LOCALE = 'fr-FR';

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
  latencyMilliseconds: number;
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

  useSpeechRecognitionEvent('result', (resultEvent) => {
    const bestTranscript = resultEvent.results[0]?.transcript ?? '';
    if (resultEvent.isFinal) finalTranscriptRef.current = `${finalTranscriptRef.current} ${bestTranscript}`.trim();
  });
  useSpeechRecognitionEvent('error', (errorEvent) => {
    errorRef.current = { errorCode: errorEvent.error, errorMessage: errorEvent.message };
  });
  useSpeechRecognitionEvent('end', () => {
    setIsListening(false);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);
    const resolveOutcome = resolveOutcomeRef.current;
    resolveOutcomeRef.current = null;
    resolveOutcome?.({
      transcript: finalTranscriptRef.current,
      errorCode: errorRef.current?.errorCode ?? null,
      errorMessage: errorRef.current?.errorMessage ?? null,
      recognitionLocation: capabilitiesRef.current?.recognitionLocation ?? 'unavailable',
      latencyMilliseconds: Date.now() - listeningStartTimeRef.current,
    });
  });

  /** Resolves after the recogniser ends (silence detected, stop() pressed, or 15 s). */
  const listenOnce = useCallback(async (): Promise<DeviceRecognitionOutcome> => {
    stopAllPlayback();
    const currentCapabilities = capabilitiesRef.current ?? (await refreshCapabilities());
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      return { transcript: '', errorCode: 'not-allowed', errorMessage: 'Microphone permission denied', recognitionLocation: currentCapabilities.recognitionLocation, latencyMilliseconds: 0 };
    }
    finalTranscriptRef.current = '';
    errorRef.current = null;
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
      });
      safetyTimeoutRef.current = setTimeout(() => ExpoSpeechRecognitionModule.stop(), maximumRecordingMilliseconds);
    });
  }, [refreshCapabilities]);

  const stopListening = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

  return { listenOnce, stopListening, isListening, capabilities, refreshCapabilities };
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