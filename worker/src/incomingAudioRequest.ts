import { ClientRequestError } from './httpResponses';
import { isAzureCompatibleWav, readWavAudioFormat, type WavAudioFormat } from './wavFormat';

/** 15 s of 16 kHz mono 16-bit audio is ~480 KB; leave headroom but refuse anything huge. */
const MAXIMUM_AUDIO_BYTES = 2 * 1024 * 1024;
/** Azure: pronunciation assessment audio should be at most 30 s. */
const MAXIMUM_AUDIO_SECONDS = 30;

export interface IncomingAudioRequest {
  wavAudioBytes: ArrayBuffer;
  wavAudioFormat: WavAudioFormat;
  textFields: Record<string, string>;
}

/**
 * Reads a multipart/form-data request with an `audio` file field (WAV PCM 16 kHz mono 16-bit)
 * plus text fields. The audio is only kept in memory for this request and is never stored.
 */
export async function readIncomingAudioRequest(
  request: Request,
  requiredTextFieldNames: readonly string[],
  optionalTextFieldNames: readonly string[] = [],
): Promise<IncomingAudioRequest> {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    throw new ClientRequestError(415, 'unsupported_content_type', 'Expected multipart/form-data');
  }
  const declaredLength = Number(request.headers.get('Content-Length') ?? '0');
  if (declaredLength > MAXIMUM_AUDIO_BYTES + 64 * 1024) {
    throw new ClientRequestError(413, 'audio_too_large', `Body is ${declaredLength} bytes`);
  }

  const formData = await request.formData();
  const audioField = formData.get('audio');
  if (audioField === null || typeof audioField === 'string') {
    throw new ClientRequestError(400, 'missing_audio', 'Form field "audio" must be a file');
  }
  const wavAudioBytes = await audioField.arrayBuffer();
  if (wavAudioBytes.byteLength > MAXIMUM_AUDIO_BYTES) {
    throw new ClientRequestError(413, 'audio_too_large', `Audio is ${wavAudioBytes.byteLength} bytes`);
  }

  const wavAudioFormat = readWavAudioFormat(wavAudioBytes);
  if (!wavAudioFormat) {
    throw new ClientRequestError(400, 'audio_not_wav', 'The audio file has no valid RIFF/WAVE header');
  }
  if (!isAzureCompatibleWav(wavAudioFormat)) {
    throw new ClientRequestError(
      400,
      'audio_wrong_format',
      `Expected PCM 16 kHz mono 16-bit, received ${JSON.stringify(wavAudioFormat)}`,
    );
  }
  if (wavAudioFormat.durationSeconds > MAXIMUM_AUDIO_SECONDS) {
    throw new ClientRequestError(400, 'audio_too_long', `Audio is ${wavAudioFormat.durationSeconds} s`);
  }

  const textFields: Record<string, string> = {};
  for (const fieldName of requiredTextFieldNames) {
    const fieldValue = formData.get(fieldName);
    if (typeof fieldValue !== 'string' || fieldValue.trim() === '') {
      throw new ClientRequestError(400, 'missing_field', `Form field "${fieldName}" is required`);
    }
    textFields[fieldName] = fieldValue.trim();
  }
  for (const fieldName of optionalTextFieldNames) {
    const fieldValue = formData.get(fieldName);
    if (typeof fieldValue === 'string' && fieldValue.trim() !== '') textFields[fieldName] = fieldValue.trim();
  }
  return { wavAudioBytes, wavAudioFormat, textFields };
}
