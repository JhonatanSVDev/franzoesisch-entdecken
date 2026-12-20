import { describe, expect, it } from 'vitest';
import { buildPronunciationAssessmentHeader, buildSpeechSsml, buildSpellingSsml, lettersOf, simplifyAzureRecognitionResponse } from '../src/index';

describe('speech-shared', () => {
  it('builds SSML with the learner rates and a pause between sentences', () => {
    const ssml = buildSpeechSsml("Bonjour ! C'est très gentil.", 'fr-FR-DeniseNeural', 'normal');
    expect(ssml).toContain('<voice name="fr-FR-DeniseNeural"><prosody rate="-10%">');
    expect(ssml).toContain('Bonjour !<break time="350ms"/>C&apos;est très gentil.');
  });

  it('adds a character pitch to the prosody only when set, and rejects anything but a signed percentage', () => {
    const withoutPitch = buildSpeechSsml('Je vais sous la table !', 'fr-FR-EloiseNeural', 'normal');
    expect(withoutPitch).toContain('<voice name="fr-FR-EloiseNeural"><prosody rate="-10%">');
    expect(buildSpeechSsml('Je vais sous la table !', 'fr-FR-EloiseNeural', 'normal', undefined)).toBe(withoutPitch);
    expect(buildSpeechSsml('Je vais sous la table !', 'fr-FR-EloiseNeural', 'slow', '+8%')).toContain('<prosody rate="-30%" pitch="+8%">');
    expect(buildSpellingSsml('Noah', 'fr-FR-EloiseNeural', 'normal', 'sayAsCharacters', '-5%')).toContain('pitch="-5%"');
    expect(() => buildSpeechSsml('Salut', 'fr-FR-EloiseNeural', 'normal', '8%"><bad')).toThrow('voicePitch no válido');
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

describe('spelling out a word («Hör und tipp!»)', () => {
  it('uses say-as characters, or each letter with a pause', () => {
    expect(lettersOf("Genève")).toEqual(['G', 'E', 'N', 'È', 'V', 'E']);
    expect(lettersOf("d'Arc-en")).toEqual(['D', 'A', 'R', 'C', 'E', 'N']);
    const sayAs = buildSpellingSsml('Weber', 'fr-FR-JosephineNeural', 'slow', 'sayAsCharacters');
    expect(sayAs).toContain('<prosody rate="-30%"><say-as interpret-as="characters">WEBER</say-as></prosody>');
    const separateLetters = buildSpellingSsml('Weber', 'fr-FR-JosephineNeural', 'normal', 'separateLetters');
    expect(separateLetters).toContain('W<break time="300ms"/>E<break time="300ms"/>B<break time="300ms"/>E<break time="300ms"/>R');
  });
});
