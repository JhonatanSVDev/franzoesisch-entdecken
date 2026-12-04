/**
 * Only one component may use the microphone at a time. The WAV recorder (card 1 / card 3 online)
 * registers how to stop itself; the device recogniser releases it before it starts listening.
 */
type ActiveRecordingStopper = () => Promise<void>;

let activeRecordingStopper: ActiveRecordingStopper | null = null;

export function registerActiveRecording(stopRecording: ActiveRecordingStopper | null): void {
  activeRecordingStopper = stopRecording;
}

/** Stops a running WAV recording (if any). Returns true if one had to be stopped. */
export async function releaseMicrophoneFromRecorder(): Promise<boolean> {
  const stopRecording = activeRecordingStopper;
  if (!stopRecording) return false;
  activeRecordingStopper = null;
  try {
    await stopRecording();
  } catch {
    // the recorder may already have stopped on its own
  }
  return true;
}
