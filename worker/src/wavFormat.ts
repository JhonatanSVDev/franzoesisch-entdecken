export interface WavAudioFormat {
  audioFormatCode: number; // 1 = PCM
  channelCount: number;
  sampleRateHz: number;
  bitsPerSample: number;
  durationSeconds: number;
}

/** Reads the RIFF/WAVE header. Returns null if the bytes are not a WAV file. */
export function readWavAudioFormat(wavBytes: ArrayBuffer): WavAudioFormat | null {
  const byteView = new DataView(wavBytes);
  const readFourCharacterCode = (byteOffset: number): string =>
    String.fromCharCode(
      byteView.getUint8(byteOffset),
      byteView.getUint8(byteOffset + 1),
      byteView.getUint8(byteOffset + 2),
      byteView.getUint8(byteOffset + 3),
    );

  if (wavBytes.byteLength < 44) return null;
  if (readFourCharacterCode(0) !== 'RIFF' || readFourCharacterCode(8) !== 'WAVE') return null;

  let formatChunk: Omit<WavAudioFormat, 'durationSeconds'> | null = null;
  let dataChunkByteLength = 0;
  let chunkOffset = 12;
  while (chunkOffset + 8 <= wavBytes.byteLength) {
    const chunkIdentifier = readFourCharacterCode(chunkOffset);
    const chunkByteLength = byteView.getUint32(chunkOffset + 4, true);
    const chunkBodyOffset = chunkOffset + 8;
    if (chunkIdentifier === 'fmt ' && chunkBodyOffset + 16 <= wavBytes.byteLength) {
      formatChunk = {
        audioFormatCode: byteView.getUint16(chunkBodyOffset, true),
        channelCount: byteView.getUint16(chunkBodyOffset + 2, true),
        sampleRateHz: byteView.getUint32(chunkBodyOffset + 4, true),
        bitsPerSample: byteView.getUint16(chunkBodyOffset + 14, true),
      };
    } else if (chunkIdentifier === 'data') {
      // Some recorders write 0 or 0xFFFFFFFF while streaming; fall back to the real remaining size.
      const remainingBytes = wavBytes.byteLength - chunkBodyOffset;
      dataChunkByteLength = chunkByteLength > 0 && chunkByteLength <= remainingBytes ? chunkByteLength : remainingBytes;
      break;
    }
    chunkOffset = chunkBodyOffset + chunkByteLength + (chunkByteLength % 2);
  }
  if (!formatChunk) return null;

  const bytesPerSecond = formatChunk.sampleRateHz * formatChunk.channelCount * (formatChunk.bitsPerSample / 8);
  return {
    ...formatChunk,
    durationSeconds: bytesPerSecond > 0 ? Math.round((dataChunkByteLength / bytesPerSecond) * 100) / 100 : 0,
  };
}

export function isAzureCompatibleWav(audioFormat: WavAudioFormat): boolean {
  return (
    audioFormat.audioFormatCode === 1 &&
    audioFormat.channelCount === 1 &&
    audioFormat.sampleRateHz === 16000 &&
    audioFormat.bitsPerSample === 16
  );
}
