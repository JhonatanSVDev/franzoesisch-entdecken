import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { fetchSpeechAudioFile, type SpeechSpeed } from '../api/workerClient';

let currentAudioPlayer: AudioPlayer | null = null;
/** Increases on every new playback request, so a slow download never plays over a newer sound. */
let playbackRequestCounter = 0;

function releaseCurrentPlayer(): void {
  currentAudioPlayer?.remove();
  currentAudioPlayer = null;
}

/** Plays a local audio file (the learner's WAV or a cached TTS MP3). Only one sound plays at a time. */
export function playAudioFile(audioFileUri: string): void {
  playbackRequestCounter++;
  Speech.stop();
  releaseCurrentPlayer();
  const audioPlayer = createAudioPlayer(audioFileUri);
  currentAudioPlayer = audioPlayer;
  audioPlayer.addListener('playbackStatusUpdate', (playbackStatus) => {
    if (playbackStatus.didJustFinish && currentAudioPlayer === audioPlayer) releaseCurrentPlayer();
  });
  audioPlayer.play();
}

/** Device voice is ONLY the offline fallback (PRD 6.4): ~90 % / ~70 % of native speed. */
export const DEVICE_SPEECH_RATE_BY_SPEED: Record<SpeechSpeed, number> = { normal: 0.85, slow: 0.65 };

export type SpeakingVoice = 'claire' | 'narrator';

export interface SpokenAudioInfo {
  audioSource: 'azureNeural' | 'deviceFallback';
  cacheStatus: string | null;
  voiceName: string | null;
  latencyMilliseconds: number;
  fallbackReason: string | null;
}

/**
 * Reads French text aloud: Azure neural voice through the Worker (cached MP3), or the device's
 * TTS when offline / the Worker fails. Returns what was used, for the debug panel.
 */
export async function speakFrench(frenchText: string, speechSpeed: SpeechSpeed = 'normal', speakingVoice: SpeakingVoice = 'narrator'): Promise<SpokenAudioInfo> {
  const thisPlaybackRequest = ++playbackRequestCounter;
  releaseCurrentPlayer();
  Speech.stop();
  try {
    const speechAudio = await fetchSpeechAudioFile({ text: frenchText, voice: speakingVoice, speed: speechSpeed, format: 'mp3' });
    if (thisPlaybackRequest === playbackRequestCounter) {
      playAudioFile(speechAudio.fileUri);
      playbackRequestCounter = thisPlaybackRequest;
    }
    return {
      audioSource: 'azureNeural',
      cacheStatus: speechAudio.cacheStatus,
      voiceName: speechAudio.voiceName,
      latencyMilliseconds: speechAudio.latencyMilliseconds,
      fallbackReason: null,
    };
  } catch (speechError) {
    if (thisPlaybackRequest === playbackRequestCounter) {
      Speech.speak(frenchText, { language: 'fr-FR', rate: DEVICE_SPEECH_RATE_BY_SPEED[speechSpeed] });
    }
    return {
      audioSource: 'deviceFallback',
      cacheStatus: null,
      voiceName: null,
      latencyMilliseconds: 0,
      fallbackReason: speechError instanceof Error ? speechError.message : String(speechError),
    };
  }
}

export function stopAllPlayback(): void {
  playbackRequestCounter++;
  releaseCurrentPlayer();
  Speech.stop();
}

/**
 * For the debug panel: is a French TTS voice installed on this device (offline fallback)?
 * Android's TTS engine starts asynchronously, so getVoices fails right after app start
 * ("Unable to get voices"); retry a few times before reporting a problem.
 */
export async function describeFrenchVoices(): Promise<string> {
  let availableVoices: Speech.Voice[] = [];
  let lastVoiceError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      availableVoices = await Speech.getAvailableVoicesAsync();
      lastVoiceError = null;
      if (availableVoices.length > 0) break;
    } catch (voiceError) {
      lastVoiceError = voiceError;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  if (lastVoiceError) return `TTS not ready: ${String(lastVoiceError)}`;
  const frenchVoices = availableVoices.filter((voice) => voice.language.toLowerCase().startsWith('fr'));
  if (frenchVoices.length === 0) return 'Keine französische TTS-Stimme gefunden';
  const offlineVoiceCount = frenchVoices.filter((voice) => !voice.identifier.includes('network')).length;
  return `${frenchVoices.length} französische Stimmen (${offlineVoiceCount} vermutlich offline)`;
}
