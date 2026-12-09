/**
 * «Phone» effect for voice messages (PRD v7.1, Episode 6 lesson 2): a gentle telephone band
 * (300–3400 Hz), a short beep before and after, same MP3 format as every other content file.
 * Runs the local ffmpeg; nothing leaves the build machine.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PHONE_BAND_LOW_HERTZ = 300;
export const PHONE_BAND_HIGH_HERTZ = 3400;
const BEEP_FREQUENCY_HERTZ = 1000;
const BEEP_SECONDS = 0.25;
const GAP_SECONDS = 0.35;
/** Same as the Azure output «audio-24khz-48kbitrate-mono-mp3». */
const SAMPLE_RATE = 24000;
const MP3_BITRATE = '48k';

/** Turns plain voice MP3 into the phone version (injectable, so tests need no ffmpeg). */
export type PhoneEffectRenderer = (voiceMp3: Uint8Array) => Uint8Array;

export class PhoneEffectError extends Error {}

/** The ffmpeg filter graph: beep · pause · band-limited voice · pause · beep. */
export function buildPhoneFilterGraph(): string {
  const sameFormat = `aformat=sample_fmts=fltp:sample_rates=${SAMPLE_RATE}:channel_layouts=mono`;
  const beep = (label: string) => `sine=frequency=${BEEP_FREQUENCY_HERTZ}:sample_rate=${SAMPLE_RATE}:duration=${BEEP_SECONDS},volume=0.25,afade=t=out:st=${BEEP_SECONDS - 0.03}:d=0.03,${sameFormat}[${label}]`;
  const gap = (label: string) => `anullsrc=r=${SAMPLE_RATE}:cl=mono:d=${GAP_SECONDS},${sameFormat}[${label}]`;
  return [
    beep('beepBefore'),
    gap('gapBefore'),
    `[0:a]${sameFormat},highpass=f=${PHONE_BAND_LOW_HERTZ},lowpass=f=${PHONE_BAND_HIGH_HERTZ},volume=1.2[phoneVoice]`,
    gap('gapAfter'),
    beep('beepAfter'),
    '[beepBefore][gapBefore][phoneVoice][gapAfter][beepAfter]concat=n=5:v=0:a=1[phoneMessage]',
  ].join(';');
}

export function renderPhoneEffectWithFfmpeg(voiceMp3: Uint8Array, ffmpegCommand = 'ffmpeg'): Uint8Array {
  const workFolder = mkdtempSync(join(tmpdir(), 'phone-effect-'));
  try {
    const inputPath = join(workFolder, 'voice.mp3');
    const outputPath = join(workFolder, 'phone.mp3');
    writeFileSync(inputPath, voiceMp3);
    const ffmpegRun = spawnSync(
      ffmpegCommand,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath, '-filter_complex', buildPhoneFilterGraph(), '-map', '[phoneMessage]', '-ac', '1', '-ar', String(SAMPLE_RATE), '-b:a', MP3_BITRATE, outputPath],
      { encoding: 'utf8' },
    );
    if (ffmpegRun.error) throw new PhoneEffectError(`No se pudo ejecutar ffmpeg (${ffmpegRun.error.message}). Instálalo y ponlo en el PATH para los mensajes de voz.`);
    if (ffmpegRun.status !== 0) throw new PhoneEffectError(`ffmpeg falló con el efecto de teléfono: ${ffmpegRun.stderr.slice(0, 400)}`);
    return new Uint8Array(readFileSync(outputPath));
  } finally {
    rmSync(workFolder, { recursive: true, force: true });
  }
}
