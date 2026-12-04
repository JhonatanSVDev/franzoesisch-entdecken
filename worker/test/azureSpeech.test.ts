import { describe, expect, it } from 'vitest';
import {
  buildPronunciationAssessmentHeader,
  buildShortAudioRecognitionUrl,
  simplifyAzureRecognitionResponse,
} from '../src/azureSpeech';
import { areTokensEqual } from '../src/accessControl';
import { isAzureCompatibleWav, readWavAudioFormat } from '../src/wavFormat';

function decodeBase64Utf8(base64Text: string): string {
  const binaryString = atob(base64Text);
  return new TextDecoder().decode(Uint8Array.from(binaryString, (character) => character.charCodeAt(0)));
}

describe('Pronunciation-Assessment header', () => {
  it('is base64 of UTF-8 JSON and keeps French accents intact', () => {
    const headerValue = buildPronunciationAssessmentHeader("Je voudrais une baguette, s'il vous plaît.");
    expect(JSON.parse(decodeBase64Utf8(headerValue))).toEqual({
      ReferenceText: "Je voudrais une baguette, s'il vous plaît.",
      GradingSystem: 'HundredMark',
      Granularity: 'Word',
      Dimension: 'Comprehensive',
      EnableMiscue: true,
    });
  });
});

describe('buildShortAudioRecognitionUrl', () => {
  it('uses the regional host by default', () => {
    const recognitionUrl = buildShortAudioRecognitionUrl({ AZURE_SPEECH_REGION: 'westeurope' });
    expect(recognitionUrl.origin).toBe('https://westeurope.stt.speech.microsoft.com');
    expect(recognitionUrl.searchParams.get('language')).toBe('fr-FR');
    expect(recognitionUrl.searchParams.get('format')).toBe('detailed');
  });

  it('uses a custom resource endpoint when given', () => {
    const recognitionUrl = buildShortAudioRecognitionUrl({
      AZURE_SPEECH_REGION: 'westeurope',
      AZURE_SPEECH_ENDPOINT: 'https://my-speech.cognitiveservices.azure.com/',
    });
    expect(recognitionUrl.href.startsWith('https://my-speech.cognitiveservices.azure.com/stt/speech/recognition/')).toBe(true);
  });
});

describe('simplifyAzureRecognitionResponse', () => {
  it('reads the flat REST shape', () => {
    const simplifiedResult = simplifyAzureRecognitionResponse({
      RecognitionStatus: 'Success',
      NBest: [
        {
          Display: 'Je voudrais une baguette.',
          Words: [
            { Word: 'je', AccuracyScore: 98, ErrorType: 'None' },
            { Word: 'voudrais', AccuracyScore: 55, ErrorType: 'Mispronunciation' },
            { Word: 'plaît', AccuracyScore: 0, ErrorType: 'Omission' },
          ],
        },
      ],
    });
    expect(simplifiedResult).toEqual({
      recognitionStatus: 'Success',
      transcript: 'Je voudrais une baguette.',
      words: [
        { word: 'je', accuracyScore: 98, errorType: 'None' },
        { word: 'voudrais', accuracyScore: 55, errorType: 'Mispronunciation' },
        { word: 'plaît', accuracyScore: 0, errorType: 'Omission' },
      ],
    });
  });

  it('reads the nested SDK-style shape', () => {
    const simplifiedResult = simplifyAzureRecognitionResponse({
      RecognitionStatus: 'Success',
      NBest: [{ Lexical: 'je', Words: [{ Word: 'je', PronunciationAssessment: { AccuracyScore: 91, ErrorType: 'None' } }] }],
    });
    expect(simplifiedResult.words).toEqual([{ word: 'je', accuracyScore: 91, errorType: 'None' }]);
  });

  it('handles NoMatch without NBest', () => {
    expect(simplifyAzureRecognitionResponse({ RecognitionStatus: 'NoMatch' })).toEqual({
      recognitionStatus: 'NoMatch',
      transcript: '',
      words: [],
    });
  });
});

function buildWavHeader(sampleRateHz: number, channelCount: number, bitsPerSample: number, dataByteLength: number): ArrayBuffer {
  const wavBytes = new ArrayBuffer(44 + dataByteLength);
  const byteView = new DataView(wavBytes);
  const writeText = (byteOffset: number, text: string) =>
    [...text].forEach((character, characterIndex) => byteView.setUint8(byteOffset + characterIndex, character.charCodeAt(0)));
  writeText(0, 'RIFF');
  byteView.setUint32(4, 36 + dataByteLength, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  byteView.setUint32(16, 16, true);
  byteView.setUint16(20, 1, true);
  byteView.setUint16(22, channelCount, true);
  byteView.setUint32(24, sampleRateHz, true);
  byteView.setUint32(28, (sampleRateHz * channelCount * bitsPerSample) / 8, true);
  byteView.setUint16(32, (channelCount * bitsPerSample) / 8, true);
  byteView.setUint16(34, bitsPerSample, true);
  writeText(36, 'data');
  byteView.setUint32(40, dataByteLength, true);
  return wavBytes;
}

describe('readWavAudioFormat', () => {
  it('recognises 16 kHz mono 16-bit PCM and computes the duration', () => {
    const audioFormat = readWavAudioFormat(buildWavHeader(16000, 1, 16, 32000));
    expect(audioFormat).toEqual({ audioFormatCode: 1, channelCount: 1, sampleRateHz: 16000, bitsPerSample: 16, durationSeconds: 1 });
    expect(audioFormat && isAzureCompatibleWav(audioFormat)).toBe(true);
  });

  it('flags 44.1 kHz stereo as incompatible', () => {
    const audioFormat = readWavAudioFormat(buildWavHeader(44100, 2, 16, 1000));
    expect(audioFormat && isAzureCompatibleWav(audioFormat)).toBe(false);
  });

  it('returns null for non-WAV bytes', () => {
    const textBytes = new TextEncoder().encode('x'.repeat(100));
    const notWavBytes = new ArrayBuffer(textBytes.byteLength);
    new Uint8Array(notWavBytes).set(textBytes);
    expect(readWavAudioFormat(notWavBytes)).toBeNull();
  });
});

describe('areTokensEqual', () => {
  it('compares tokens', () => {
    expect(areTokensEqual('abc123', 'abc123')).toBe(true);
    expect(areTokensEqual('abc124', 'abc123')).toBe(false);
    expect(areTokensEqual('abc', 'abc123')).toBe(false);
  });
});

describe('phoneme detail (calibration mode)', () => {
  it('asks for phoneme granularity without the en-US-only options', () => {
    const headerParameters = JSON.parse(decodeBase64Utf8(buildPronunciationAssessmentHeader('Bonjour', true)));
    expect(headerParameters.Granularity).toBe('Phoneme');
    expect(headerParameters).not.toHaveProperty('PhonemeAlphabet');
    expect(headerParameters).not.toHaveProperty('NBestPhonemeCount');
  });

  it('keeps word granularity without phoneme detail', () => {
    const headerParameters = JSON.parse(decodeBase64Utf8(buildPronunciationAssessmentHeader('Bonjour')));
    expect(headerParameters.Granularity).toBe('Word');
  });

  it('reads the real fr-FR shape: empty phoneme names, scores, syllable graphemes', () => {
    // Shape of a real Azure fr-FR response (2026-12-03): "Phoneme" is always "".
    const simplifiedResult = simplifyAzureRecognitionResponse({
      RecognitionStatus: 'Success',
      NBest: [
        {
          Display: 'Je voudrais.',
          Words: [
            {
              Word: 'voudrais',
              AccuracyScore: 97,
              ErrorType: 'None',
              Syllables: [
                { Syllable: '', Grapheme: 'vou', AccuracyScore: 95 },
                { Syllable: '', Grapheme: 'drais', AccuracyScore: 98 },
              ],
              Phonemes: [
                { Phoneme: '', AccuracyScore: 97, NBestPhonemes: [{ Phoneme: '', Score: 100 }] },
                { Phoneme: '', PronunciationAssessment: { AccuracyScore: 61 } },
              ],
            },
          ],
        },
      ],
    });
    expect(simplifiedResult.words[0]?.phonemes).toEqual([
      { positionInWord: 1, accuracyScore: 97 },
      { positionInWord: 2, accuracyScore: 61 },
    ]);
    expect(simplifiedResult.words[0]?.syllables).toEqual([
      { grapheme: 'vou', accuracyScore: 95 },
      { grapheme: 'drais', accuracyScore: 98 },
    ]);
  });
});
