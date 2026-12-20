/** A spoken attempt stops automatically after 15 s. */
export const MAXIMUM_RECORDING_MILLISECONDS = 15_000;
/**
 * «Lies deine Rede vor!» (Ep. 12): a speech of 4–5 sentences takes about 25 s, so only this recording
 * may last 30 s. It stops just before, because the Worker refuses audio longer than 30 s.
 */
export const READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS = 29_500;
