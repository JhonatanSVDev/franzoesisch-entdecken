/**
 * One sound at a time. Order of sources (PRD 6.4):
 * 1. the MP3 from the downloaded lesson content (Azure neural voice, generated at build time);
 * 2. for text without a prepared file (e.g. a single word to practise): Azure TTS through the Worker;
 * 3. the device's French voice, only as the offline fallback.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { fetchSpeechAudioFile, type SpeechSpeed } from '../api/workerClient';

export type { SpeechSpeed };
/** Prepared content files also exist at native speed («Herausfordernd», PRD v7 §3.3). */
export type ContentSpeechSpeed = SpeechSpeed | 'natural';

export type PlaybackEnd = 'finished' | 'interrupted';

let currentAudioPlayer: AudioPlayer | null = null;
let finishCurrentPlayback: ((playbackEnd: PlaybackEnd) => void) | null = null;
/** Increases on every new playback request, so a slow download never plays over a newer sound. */
let playbackRequestCounter = 0;
/**
 * Settings → «Hörtempo» for French text without a prepared file (speakFrench at normal speed). Prepared
 * content files get their rate from playbackSpeed.ts with every call; the slow speed is never slowed further.
 */
let textWithoutFilePlaybackRate = 1;

export function setListeningSpeedFactor(speedFactor: number): void {
  textWithoutFilePlaybackRate = Math.min(1, Math.max(0.5, speedFactor));
}

function endCurrentPlayback(playbackEnd: PlaybackEnd): void {
  const finishPlayback = finishCurrentPlayback;
  finishCurrentPlayback = null;
  currentAudioPlayer?.remove();
  currentAudioPlayer = null;
  finishPlayback?.(playbackEnd);
}

/**
 * Plays a local audio file and resolves when it ends or another sound interrupts it.
 * playbackRate: 1 = as recorded (the learner's own recording always); below 1 slows the voice down and
 * keeps its pitch (expo-audio on Android: PlaybackParameters(rate, pitch 1) while shouldCorrectPitch).
 */
export function playAudioFile(audioFileUri: string, playbackRate = 1): Promise<PlaybackEnd> {
  playbackRequestCounter++;
  Speech.stop();
  endCurrentPlayback('interrupted');
  return new Promise<PlaybackEnd>((resolvePlayback) => {
    const audioPlayer = createAudioPlayer(audioFileUri);
    currentAudioPlayer = audioPlayer;
    finishCurrentPlayback = resolvePlayback;
    audioPlayer.addListener('playbackStatusUpdate', (playbackStatus) => {
      if (playbackStatus.didJustFinish && currentAudioPlayer === audioPlayer) endCurrentPlayback('finished');
    });
    if (playbackRate !== 1) {
      audioPlayer.shouldCorrectPitch = true;
      audioPlayer.setPlaybackRate(playbackRate, 'high');
    }
    audioPlayer.play();
  });
}

/** Device voice is ONLY the offline fallback (PRD 6.4): ~90 % / ~70 % / 100 % of native speed. */
export const DEVICE_SPEECH_RATE_BY_SPEED: Record<ContentSpeechSpeed, number> = { normal: 0.85, slow: 0.65, natural: 1 };

function speakWithDeviceVoice(frenchText: string, speechSpeed: ContentSpeechSpeed, playbackRate = 1): Promise<PlaybackEnd> {
  return new Promise<PlaybackEnd>((resolvePlayback) => {
    finishCurrentPlayback = resolvePlayback;
    // Speech events arrive asynchronously: a late "stopped" of an older utterance must not end a newer sound.
    const endIfStillCurrent = (playbackEnd: PlaybackEnd) => {
      if (finishCurrentPlayback === resolvePlayback) endCurrentPlayback(playbackEnd);
    };
    Speech.speak(frenchText, {
      language: 'fr-FR',
      rate: DEVICE_SPEECH_RATE_BY_SPEED[speechSpeed] * playbackRate,
      onDone: () => endIfStillCurrent('finished'),
      onStopped: () => endIfStillCurrent('interrupted'),
      onError: () => endIfStillCurrent('interrupted'),
    });
  });
}

export interface PlaybackReport {
  audioSource: 'contentFile' | 'azureNeural' | 'deviceFallback';
  playbackEnd: PlaybackEnd;
  fallbackReason: string | null;
}

/**
 * Plays prepared content audio. contentFileUri is null when the file is not on the phone (should
 * not happen after a complete download); then the device voice reads fallbackText.
 */
export async function playContentAudio(
  contentFileUri: string | null,
  fallbackText: string,
  speechSpeed: ContentSpeechSpeed,
  playbackRate = 1,
): Promise<PlaybackReport> {
  if (contentFileUri) return { audioSource: 'contentFile', playbackEnd: await playAudioFile(contentFileUri, playbackRate), fallbackReason: null };
  stopAllPlayback();
  return {
    audioSource: 'deviceFallback',
    playbackEnd: await speakWithDeviceVoice(fallbackText, speechSpeed, playbackRate),
    fallbackReason: 'content file missing',
  };
}

/**
 * Reads arbitrary French text (a single word to practise): Azure neural voice through the Worker
 * (cached), or the device voice when offline.
 */
export async function speakFrench(frenchText: string, speechSpeed: SpeechSpeed, voiceName: string): Promise<PlaybackReport> {
  const thisPlaybackRequest = ++playbackRequestCounter;
  // The slow version is always played as generated (🐢); only the normal one follows «Hörtempo».
  const playbackRate = speechSpeed === 'slow' ? 1 : textWithoutFilePlaybackRate;
  Speech.stop();
  endCurrentPlayback('interrupted');
  try {
    const speechAudio = await fetchSpeechAudioFile({ text: frenchText, voice: voiceName, speed: speechSpeed, format: 'mp3' });
    if (thisPlaybackRequest !== playbackRequestCounter) return { audioSource: 'azureNeural', playbackEnd: 'interrupted', fallbackReason: null };
    return { audioSource: 'azureNeural', playbackEnd: await playAudioFile(speechAudio.fileUri, playbackRate), fallbackReason: null };
  } catch (speechError) {
    if (thisPlaybackRequest !== playbackRequestCounter) return { audioSource: 'deviceFallback', playbackEnd: 'interrupted', fallbackReason: null };
    return {
      audioSource: 'deviceFallback',
      playbackEnd: await speakWithDeviceVoice(frenchText, speechSpeed, playbackRate),
      fallbackReason: speechError instanceof Error ? speechError.message : String(speechError),
    };
  }
}

export function stopAllPlayback(): void {
  playbackRequestCounter++;
  Speech.stop();
  endCurrentPlayback('interrupted');
}
