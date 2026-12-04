import {
  formatRecognitionEventLog,
  selectRecognizedTranscript,
  shouldIgnoreRecognitionError,
  type RecognitionResultSnapshot,
} from '../audio/recognitionTranscript';

describe('selectRecognizedTranscript', () => {
  it('prefers the final result over interim results', () => {
    const receivedResults: RecognitionResultSnapshot[] = [
      { transcript: 'je voudrais', isFinal: false },
      { transcript: 'je voudrais un café', isFinal: false },
      { transcript: 'Je voudrais un café', isFinal: true },
    ];
    expect(selectRecognizedTranscript(receivedResults)).toEqual({ transcript: 'Je voudrais un café', transcriptSource: 'final' });
  });

  it('joins several non-empty final segments', () => {
    const receivedResults: RecognitionResultSnapshot[] = [
      { transcript: 'je voudrais ', isFinal: true },
      { transcript: '', isFinal: true },
      { transcript: ' un café', isFinal: true },
    ];
    expect(selectRecognizedTranscript(receivedResults).transcript).toBe('je voudrais un café');
  });

  it('falls back to the LAST non-empty interim result when the final result is empty (nomatch)', () => {
    const receivedResults: RecognitionResultSnapshot[] = [
      { transcript: 'je', isFinal: false },
      { transcript: 'je voudrais un café', isFinal: false },
      { transcript: '  ', isFinal: false },
      { transcript: '', isFinal: true },
    ];
    expect(selectRecognizedTranscript(receivedResults)).toEqual({ transcript: 'je voudrais un café', transcriptSource: 'interim' });
  });

  it('reports none when nothing usable arrived', () => {
    expect(selectRecognizedTranscript([])).toEqual({ transcript: '', transcriptSource: 'none' });
    expect(selectRecognizedTranscript([{ transcript: ' ', isFinal: true }])).toEqual({ transcript: '', transcriptSource: 'none' });
  });
});

describe('shouldIgnoreRecognitionError', () => {
  it('ignores no-speech and speech-timeout when an interim transcript exists', () => {
    const interimTranscript = { transcript: 'bonjour', transcriptSource: 'interim' as const };
    expect(shouldIgnoreRecognitionError('no-speech', interimTranscript)).toBe(true);
    expect(shouldIgnoreRecognitionError('speech-timeout', interimTranscript)).toBe(true);
  });

  it('keeps the error when nothing was recognised or the error is something else', () => {
    expect(shouldIgnoreRecognitionError('no-speech', { transcript: '', transcriptSource: 'none' })).toBe(false);
    expect(shouldIgnoreRecognitionError('audio-capture', { transcript: 'bonjour', transcriptSource: 'final' })).toBe(false);
    expect(shouldIgnoreRecognitionError(null, { transcript: 'bonjour', transcriptSource: 'final' })).toBe(false);
  });
});

describe('formatRecognitionEventLog', () => {
  it('prints one aligned line per event with its timestamp and optional detail', () => {
    expect(
      formatRecognitionEventLog([
        { eventName: 'start', millisecondsSinceStart: 15 },
        { eventName: 'result', millisecondsSinceStart: 2310, detail: 'interim «je voudrais»' },
      ]),
    ).toEqual(['   15 ms  start', ' 2310 ms  result  interim «je voudrais»']);
  });
});
