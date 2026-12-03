import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

let currentAudioPlayer: AudioPlayer | null = null;

function releaseCurrentPlayer(): void {
  currentAudioPlayer?.remove();
  currentAudioPlayer = null;
}

/** Plays a local recording (e.g. the learner's own WAV). Only one sound plays at a time. */
export function playAudioFile(audioFileUri: string): void {
  Speech.stop();
  releaseCurrentPlayer();
  const audioPlayer = createAudioPlayer(audioFileUri);
  currentAudioPlayer = audioPlayer;
  audioPlayer.addListener('playbackStatusUpdate', (playbackStatus) => {
    if (playbackStatus.didJustFinish && currentAudioPlayer === audioPlayer) releaseCurrentPlayer();
  });
  audioPlayer.play();
}

export const NORMAL_SPEECH_RATE = 1.0;
export const SLOW_SPEECH_RATE = 0.8;

/** Reads French text aloud with the device's text-to-speech (fr-FR). */
export function speakFrench(frenchText: string, speechRate: number = NORMAL_SPEECH_RATE): void {
  releaseCurrentPlayer();
  Speech.stop();
  Speech.speak(frenchText, { language: 'fr-FR', rate: speechRate });
}

export function stopAllPlayback(): void {
  releaseCurrentPlayer();
  Speech.stop();
}

/**
 * For the debug panel: is a French TTS voice installed on this device?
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
