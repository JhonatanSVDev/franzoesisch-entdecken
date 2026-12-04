import { describe, expect, it } from 'vitest';
import { buildPronunciationAssessmentHeader, buildSpeechSsml, simplifyAzureRecognitionResponse } from '../src/index';

describe('speech-shared', () => {
  it('builds SSML with the learner rates and a pause between sentences', () => {
    const ssml = buildSpeechSsml("Bonjour ! C'est très gentil.", 'fr-FR-DeniseNeural', 'normal');
    expect(ssml).toContain('<voice name="fr-FR-DeniseNeural"><prosody rate="-10%">');
    expect(ssml).toContain('Bonjour !<break time="350ms"/>C&apos;est très gentil.');
  });

  it('encodes the assessment header as UTF-8 base64 (accents survive)', () => {
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(buildPronunciationAssessmentHeader("s'il vous plaît")), (character) => character.charCodeAt(0))));
    expect(decoded).toMatchObject({ ReferenceText: "s'il vous plaît", Granularity: 'Word', EnableMiscue: true });
  });

  it('reads word scores flat or nested', () => {
    const simplified = simplifyAzureRecognitionResponse({
      RecognitionStatus: 'Success',
      NBest: [{ Display: 'Le bus.', Words: [{ Word: 'le', AccuracyScore: 90, ErrorType: 'None' }, { Word: 'bus', PronunciationAssessment: { AccuracyScore: 70, ErrorType: 'Mispronunciation' } }] }],
    });
    expect(simplified.words).toEqual([
      { word: 'le', accuracyScore: 90, errorType: 'None' },
      { word: 'bus', accuracyScore: 70, errorType: 'Mispronunciation' },
    ]);
  });
});
