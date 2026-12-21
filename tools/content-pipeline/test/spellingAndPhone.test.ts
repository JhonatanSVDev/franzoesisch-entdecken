import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';

import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SpeechRecognitionResult, SpellingStyle } from '@franzoesisch/speech-shared';
import { AzureRequestError, type SpeechService } from '../src/azureSpeechClient';
import { buildContent } from '../src/buildContent';
import { readDraftManifest } from '../src/draftServer';
import { buildPhoneFilterGraph, renderPhoneEffectWithFfmpeg } from '../src/phoneEffect';

const REAL_CONTENT_ROOT = resolve(import.meta.dirname, '../../../content');
const ALL_CONTENT_VOICES = [
  'fr-FR-BrigitteNeural', 'fr-FR-DeniseNeural', 'fr-FR-HenriNeural', 'fr-FR-YvesNeural', 'fr-FR-JacquelineNeural', 'fr-FR-ClaudeNeural',
  'fr-FR-JeromeNeural', 'fr-FR-CoralieNeural', 'fr-FR-AlainNeural', 'fr-FR-CelesteNeural', 'fr-FR-JosephineNeural', 'fr-FR-MauriceNeural', 'fr-FR-YvetteNeural',
  // Season 2 (published since 21 Dec 2026): Madame Martin, Julien and Noah.
  'fr-FR-VivienneMultilingualNeural', 'fr-FR-RemyMultilingualNeural', 'fr-FR-EloiseNeural',
];

/** Records the spelling style; can refuse say-as like an Azure resource that does not support it. */
class SpellingAwareSpeechService implements SpeechService {
  synthesizeCalls: { cleanText: string; spellingStyle: SpellingStyle | undefined }[] = [];
  constructor(private readonly refusesSayAs = false) {}

  async synthesize(cleanText: string, voiceName: string, speed: string, audioFormat: string, spellingStyle?: SpellingStyle) {
    this.synthesizeCalls.push({ cleanText, spellingStyle });
    if (this.refusesSayAs && spellingStyle === 'sayAsCharacters') throw new AzureRequestError('TTS: Azure HTTP 400 invalid SSML', 400);
    return new TextEncoder().encode(`VOICE|${voiceName}|${speed}|${audioFormat}|${spellingStyle ?? 'plain'}|${cleanText}`);
  }
  async listFrenchVoiceNames() {
    return ALL_CONTENT_VOICES;
  }
  async assessPronunciation(_wavAudio: Uint8Array, referenceText: string): Promise<SpeechRecognitionResult> {
    return { recognitionStatus: 'Success', transcript: referenceText, words: referenceText.split(/\s+/).map((word) => ({ word, accuracyScore: 95, errorType: 'None' as const })) };
  }
}

async function buildDraftAudioContaining(onlyText: string, speechService: SpeechService) {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'spelling-phone-'));
  const draftOutputRoot = join(temporaryRoot, 'drafts');
  // Episode 6 is published; a copy turns it back into a draft so its audio goes to the draft build.
  const contentRoot = join(temporaryRoot, 'content');
  // Season 2 stays out (a missing folder is «Bald verfügbar»): this test is about episode 6, and 5000 more fake audios only slow it down.
  const isSeasonTwoFolder = (sourcePath: string) => /[\\/]episodes[\\/]ep(0[7-9]|1[0-2])([\\/]|$)/.test(sourcePath);
  cpSync(REAL_CONTENT_ROOT, contentRoot, { recursive: true, filter: (sourcePath) => !sourcePath.includes(join('content', 'build')) && !isSeasonTwoFolder(sourcePath) });
  const episodeSixPath = join(contentRoot, 'episodes', 'ep06', 'episode.yaml');
  writeFileSync(episodeSixPath, readFileSync(episodeSixPath, 'utf8').replace(/^status: published/m, 'status: draft'));
  await buildContent({
    contentRoot,
    cacheRoot: join(temporaryRoot, 'cache'),
    outputRoot: join(temporaryRoot, 'publish'),
    draftOutputRoot,
    allowDraftAudio: true,
    onlyDraftSentencesContaining: onlyText,
    speechService,
    renderPhoneEffect: (voiceMp3) => new Uint8Array([...new TextEncoder().encode('PHONE|'), ...voiceMp3]),
    renderPng: () => new Uint8Array([137, 80, 78, 71]),
    log: () => undefined,
  });
  const draftAudioTexts = readDraftManifest(draftOutputRoot)
    .assets.filter((asset) => asset.path.startsWith('audio/'))
    .map((asset) => new TextDecoder().decode(readFileSync(join(draftOutputRoot, asset.path))));
  return draftAudioTexts;
}

describe('spelled words and voice messages (Hito 3)', () => {
  it('spells «Weber» with SSML say-as and plays the voicemails of episode 6 through the phone', async () => {
    const speechService = new SpellingAwareSpeechService();
    const draftAudioTexts = await buildDraftAudioContaining('Weber', speechService);

    expect(speechService.synthesizeCalls.filter((call) => call.cleanText === 'Weber').map((call) => call.spellingStyle)).toEqual([
      'sayAsCharacters',
      'sayAsCharacters',
      'sayAsCharacters',
    ]);
    // Nadia's and Monsieur Garnier's messages («… madame Weber …») get the phone effect, three speeds each.
    const phoneMessages = draftAudioTexts.filter((audioText) => audioText.startsWith('PHONE|'));
    expect(phoneMessages.length).toBeGreaterThanOrEqual(6);
    expect(phoneMessages.every((audioText) => audioText.includes('Weber'))).toBe(true);
    // The spelled word itself is never filtered.
    expect(draftAudioTexts.some((audioText) => audioText.startsWith('VOICE|') && audioText.endsWith('|sayAsCharacters|Weber'))).toBe(true);
  });

  it('falls back to letter by letter when Azure refuses say-as', async () => {
    const speechService = new SpellingAwareSpeechService(true);
    const draftAudioTexts = await buildDraftAudioContaining('Weber', speechService);
    expect(speechService.synthesizeCalls.filter((call) => call.cleanText === 'Weber' && call.spellingStyle === 'separateLetters')).toHaveLength(3);
    expect(draftAudioTexts.some((audioText) => audioText.endsWith('|separateLetters|Weber'))).toBe(true);
  });

  it('builds a telephone band of 300–3400 Hz with a beep before and after', () => {
    const filterGraph = buildPhoneFilterGraph();
    expect(filterGraph).toContain('highpass=f=300');
    expect(filterGraph).toContain('lowpass=f=3400');
    expect(filterGraph).toContain('[beepBefore][gapBefore][phoneVoice][gapAfter][beepAfter]concat=n=5');
  });

  const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
  it.skipIf(!hasFfmpeg)('renders a real MP3 with ffmpeg: same format, 1.2 s longer (two beeps and two pauses)', () => {
    const workFolder = mkdtempSync(join(tmpdir(), 'phone-ffmpeg-'));
    const voicePath = join(workFolder, 'voice.mp3');
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1.5', '-ac', '1', '-ar', '24000', '-b:a', '48k', voicePath]);
    const phoneMp3 = renderPhoneEffectWithFfmpeg(new Uint8Array(readFileSync(voicePath)));
    const phonePath = join(workFolder, 'phone.mp3');
    writeFileSync(phonePath, phoneMp3);
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=sample_rate,channels', '-of', 'default=nw=1', phonePath], { encoding: 'utf8' });
    expect(probe.stdout).toContain('sample_rate=24000');
    expect(probe.stdout).toContain('channels=1');
    expect(Number(/duration=([\d.]+)/.exec(probe.stdout)?.[1])).toBeCloseTo(2.7, 1);
  });
});
