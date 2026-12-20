/**
 * Records WAV PCM 16 kHz mono 16-bit with @siteed/audio-studio.
 * Why this library: Android's MediaRecorder (used by expo-audio) cannot write WAV/PCM, only
 * compressed formats. audio-studio uses Android's AudioRecord and writes a real WAV header, which
 * is exactly what Azure's short-audio REST API accepts. It is a maintained Expo module.
 */
import { useAudioRecorder, type AudioRecording } from '@siteed/audio-studio';
import { useCallback, useRef } from 'react';
import { MAXIMUM_RECORDING_MILLISECONDS } from './recordingLimits';
import { stopAllPlayback } from './audioPlayback';
import { registerActiveRecording } from './microphoneOwnership';
import { recordingsDirectoryPath } from './recordingStorage';

export interface FinishedWavRecording {
  fileUri: string;
  durationMilliseconds: number;
  sampleRateHz: number;
  channelCount: number;
  bitDepth: number;
  stoppedBecauseOfMaximumDuration: boolean;
}

function toFinishedRecording(audioRecording: AudioRecording, stoppedBecauseOfMaximumDuration: boolean): FinishedWavRecording {
  return {
    fileUri: audioRecording.fileUri,
    durationMilliseconds: audioRecording.durationMs,
    sampleRateHz: audioRecording.sampleRate,
    channelCount: audioRecording.channels,
    bitDepth: audioRecording.bitDepth,
    stoppedBecauseOfMaximumDuration,
  };
}

/**
 * start(onFinished) begins recording; onFinished receives the WAV either when stop() is called or
 * automatically after 15 s (or the given maximum). The handler is guaranteed to run at most once per recording.
 */
export function useWavRecorder() {
  const { startRecording, stopRecording, isRecording, durationMs } = useAudioRecorder();
  const finishedHandlerRef = useRef<((finishedRecording: FinishedWavRecording) => void) | null>(null);

  const deliverRecordingOnce = useCallback((finishedRecording: FinishedWavRecording) => {
    const finishedHandler = finishedHandlerRef.current;
    finishedHandlerRef.current = null;
    finishedHandler?.(finishedRecording);
  }, []);

  const start = useCallback(
    async (onFinished: (finishedRecording: FinishedWavRecording) => void, maximumRecordingMilliseconds: number = MAXIMUM_RECORDING_MILLISECONDS) => {
      stopAllPlayback();
      finishedHandlerRef.current = onFinished;
      await startRecording({
        sampleRate: 16000,
        channels: 1,
        encoding: 'pcm_16bit',
        output: { primary: { enabled: true, format: 'wav' } },
        outputDirectory: recordingsDirectoryPath(),
        maxDurationMs: maximumRecordingMilliseconds,
        autoStopOnMaxDuration: true,
        showNotification: false,
        enableProcessing: false,
        keepAwake: true,
        onRecordingStopped: (audioRecording, stopReason) => {
          registerActiveRecording(null);
          if (stopReason === 'maxDuration') deliverRecordingOnce(toFinishedRecording(audioRecording, true));
        },
      });
      registerActiveRecording(async () => {
        await stopRecording();
      });
    },
    [deliverRecordingOnce, startRecording, stopRecording],
  );

  const stop = useCallback(async () => {
    if (!finishedHandlerRef.current) return; // already delivered (e.g. auto-stop at the maximum)
    registerActiveRecording(null);
    const audioRecording = await stopRecording();
    deliverRecordingOnce(toFinishedRecording(audioRecording, false));
  }, [deliverRecordingOnce, stopRecording]);

  return { start, stop, isRecording, recordedMilliseconds: durationMs };
}
