import { describe, expect, it } from 'vitest';
import {
  buildSpeechCacheKey,
  buildSpeechSsml,
  escapeForSsml,
  parseTextToSpeechRequest,
  resolveVoiceName,
} from '../src/azureTextToSpeech';
import { buildRemoteAppConfig, DEFAULT_SCORING_THRESHOLDS } from '../src/remoteAppConfig';

const noVoiceOverrides = {};

describe('Azure TTS SSML', () => {
  it('uses -10% for normal and -30% for slow speech', () => {
    expect(buildSpeechSsml('Bonjour.', 'fr-FR-DeniseNeural', 'normal')).toContain('<prosody rate="-10%">');
    expect(buildSpeechSsml('Bonjour.', 'fr-FR-DeniseNeural', 'slow')).toContain('<prosody rate="-30%">');
  });

  it('puts a short break between sentences', () => {
    const ssml = buildSpeechSsml('Bonjour Claire. Ça va ?', 'fr-FR-DeniseNeural', 'normal');
    expect(ssml).toContain('Bonjour Claire.<break time="350ms"/>Ça va ?');
  });

  it('escapes XML characters and apostrophes', () => {
    expect(escapeForSsml("Qu'est-ce <b> & co")).toBe('Qu&apos;est-ce &lt;b&gt; &amp; co');
  });
});

describe('TTS requests', () => {
  it('maps characters to their configured voice', () => {
    expect(resolveVoiceName('claire', noVoiceOverrides)).toBe('fr-FR-DeniseNeural');
    expect(resolveVoiceName('narrator', { TTS_VOICE_NARRATOR: 'fr-FR-RemyMultilingualNeural' })).toBe('fr-FR-RemyMultilingualNeural');
  });

  it('accepts an explicit fr-FR neural voice and rejects anything else', () => {
    expect(resolveVoiceName('fr-FR-HenriNeural', noVoiceOverrides)).toBe('fr-FR-HenriNeural');
    expect(() => resolveVoiceName('en-US-JennyNeural', noVoiceOverrides)).toThrow();
    expect(() => resolveVoiceName('<voice>', noVoiceOverrides)).toThrow();
  });

  it('validates the body', () => {
    expect(parseTextToSpeechRequest({ text: ' Bonjour ', voice: 'claire', speed: 'slow', format: 'wav' }, noVoiceOverrides)).toEqual({
      text: 'Bonjour',
      voiceName: 'fr-FR-DeniseNeural',
      speed: 'slow',
      audioFormat: 'wav',
    });
    expect(() => parseTextToSpeechRequest({ text: '' }, noVoiceOverrides)).toThrow();
    expect(() => parseTextToSpeechRequest({ text: 'a'.repeat(401) }, noVoiceOverrides)).toThrow();
  });

  it('builds a stable cache key that changes with voice, speed and format', async () => {
    const baseRequest = { text: 'Bonjour', voiceName: 'fr-FR-DeniseNeural', speed: 'normal', audioFormat: 'mp3' } as const;
    const baseKey = await buildSpeechCacheKey(baseRequest);
    expect(baseKey).toMatch(/^tts\/[0-9a-f]{64}\.mp3$/);
    expect(await buildSpeechCacheKey(baseRequest)).toBe(baseKey);
    expect(await buildSpeechCacheKey({ ...baseRequest, speed: 'slow' })).not.toBe(baseKey);
    expect(await buildSpeechCacheKey({ ...baseRequest, voiceName: 'fr-FR-HenriNeural' })).not.toBe(baseKey);
    expect(await buildSpeechCacheKey({ ...baseRequest, audioFormat: 'wav' })).toMatch(/\.wav$/);
  });
});

describe('GET /config', () => {
  it('returns the PRD 4.5 defaults', () => {
    const remoteConfig = buildRemoteAppConfig({});
    expect(remoteConfig.thresholds).toEqual(DEFAULT_SCORING_THRESHOLDS);
    expect(remoteConfig.functionWords).toEqual(expect.arrayContaining(['ce', 'un', 'une', 'le', 'la', 'les', 'de', 'du', 'je', 'tu', 'il', 'et', 'à', 'en', 'y']));
  });

  it('applies valid overrides and ignores unknown or invalid ones', () => {
    const remoteConfig = buildRemoteAppConfig({
      APP_CONFIG_OVERRIDES: JSON.stringify({ thresholds: { weakWordAccuracy: 55, unknownThreshold: 3, perfektMeanAccuracy: 'high' } }),
    });
    expect(remoteConfig.thresholds.weakWordAccuracy).toBe(55);
    expect(remoteConfig.thresholds.perfektMeanAccuracy).toBe(70);
    expect(remoteConfig.thresholds).not.toHaveProperty('unknownThreshold');
  });

  it('survives broken override JSON', () => {
    expect(buildRemoteAppConfig({ APP_CONFIG_OVERRIDES: '{oops' }).thresholds).toEqual(DEFAULT_SCORING_THRESHOLDS);
  });
});
