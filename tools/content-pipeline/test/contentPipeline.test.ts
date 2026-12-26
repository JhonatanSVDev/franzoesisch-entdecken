import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { contentManifestSchema, episodeSchema, lessonSchema, placementTestSchema } from '@franzoesisch/content-schema';
import type { SpeechRecognitionResult } from '@franzoesisch/speech-shared';
import { AzureSpeechClient, type SpeechService } from '../src/azureSpeechClient';
import { buildContent, ContentBuildError } from '../src/buildContent';
import { sha256Hex } from '../src/contentManifest';
import { buildPlaceholderSvg, renderSvgToPng, wrapText } from '../src/placeholderImage';
import { draftFilePathForRequest, readDraftManifest } from '../src/draftServer';
import { assertAllowedBucket, publishContent, type ContentStore } from '../src/publishContent';
import { summarizeReferenceAssessment } from '../src/referenceCalibration';

const REAL_CONTENT_ROOT = resolve(import.meta.dirname, '../../../content');
const FAKE_PNG = new Uint8Array([137, 80, 78, 71]);

/** Each synthesized file contains its own inputs, so tests can check which voice/speed was used. */
class FakeSpeechService implements SpeechService {
  synthesizeCalls: { cleanText: string; voiceName: string; speed: string; audioFormat: string; voicePitch?: string }[] = [];
  assessedReferences: string[] = [];
  constructor(private readonly availableVoices: string[] = ['fr-FR-BrigitteNeural', 'fr-FR-DeniseNeural', 'fr-FR-HenriNeural', 'fr-FR-YvesNeural', 'fr-FR-JacquelineNeural', 'fr-FR-ClaudeNeural']) {}

  async synthesize(cleanText: string, voiceName: string, speed: 'normal' | 'slow' | 'natural', audioFormat: 'mp3' | 'wav', _spellingStyle?: unknown, voicePitch?: string) {
    this.synthesizeCalls.push({ cleanText, voiceName, speed, audioFormat, ...(voicePitch ? { voicePitch } : {}) });
    return new TextEncoder().encode(`${audioFormat}|${voiceName}|${speed}|${cleanText}`);
  }
  async listFrenchVoiceNames() {
    return this.availableVoices;
  }
  async assessPronunciation(_wavAudio: Uint8Array, referenceText: string): Promise<SpeechRecognitionResult> {
    this.assessedReferences.push(referenceText);
    const words = referenceText.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
    return {
      recognitionStatus: 'Success',
      transcript: referenceText,
      words: words.map((word) => ({ word, accuracyScore: word.toLowerCase().startsWith('boulangerie') ? 70 : 96, errorType: 'None' as const })),
    };
  }
}

function createTemporaryFolders() {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'content-pipeline-'));
  return { cacheRoot: join(temporaryRoot, 'cache'), outputRoot: join(temporaryRoot, 'publish'), draftOutputRoot: join(temporaryRoot, 'drafts'), temporaryRoot };
}

/** The French sentence only the fixture draft episode uses (so it has draft-only audio). */
const DRAFT_ONLY_SENTENCE = 'Bonsoir, Katrin ! Vous avez des projets pour ce soir ?';

/** A copy of the real content with only the published Episodes 1 and 2, so the fake Azure only needs their voices. */
function createContentWithEpisodesOneAndTwo(): string {
  const contentCopy = join(mkdtempSync(join(tmpdir(), 'episodes-one-two-')), 'content');
  cpSync(REAL_CONTENT_ROOT, contentCopy, { recursive: true, filter: (sourcePath) => !sourcePath.includes(`${join('content', 'build')}`) });
  for (const episodeFolderName of readdirSync(join(contentCopy, 'episodes'))) {
    if (episodeFolderName !== 'ep01' && episodeFolderName !== 'ep02') rmSync(join(contentCopy, 'episodes', episodeFolderName), { recursive: true, force: true });
  }
  return contentCopy;
}

/**
 * Copies the real content and adds a draft "ep03": episode 2 with other ids, status draft and one
 * changed dialogue line.
 */
function createContentWithDraftEpisode(temporaryRoot: string): string {
  const contentCopy = join(temporaryRoot, 'content');
  cpSync(REAL_CONTENT_ROOT, contentCopy, { recursive: true, filter: (sourcePath) => !sourcePath.includes(`${join('content', 'build')}`) });
  // Only the published episodes 1–2 stay; the test builds its own small draft «ep03» from episode 2,
  // independent of the real drafts.
  for (const episodeFolderName of readdirSync(join(contentCopy, 'episodes'))) {
    if (episodeFolderName !== 'ep01' && episodeFolderName !== 'ep02') rmSync(join(contentCopy, 'episodes', episodeFolderName), { recursive: true, force: true });
  }
  const draftFolder = join(contentCopy, 'episodes', 'ep03');
  cpSync(join(contentCopy, 'episodes', 'ep02'), draftFolder, { recursive: true });
  const episodePath = join(draftFolder, 'episode.yaml');
  writeFileSync(
    episodePath,
    readFileSync(episodePath, 'utf8').replace(/^id: ep02/m, 'id: ep03').replace(/^order: 2/m, 'order: 3').replace(/^status: published/m, 'status: draft'),
  );
  for (const lessonFileName of readdirSync(draftFolder).filter((fileName) => fileName.startsWith('lesson-'))) {
    const lessonPath = join(draftFolder, lessonFileName);
    let lessonText = readFileSync(lessonPath, 'utf8').replace(/^id: ep02-l/m, 'id: ep03-l');
    if (lessonFileName.startsWith('lesson-01')) lessonText = lessonText.replace('@claire: Bonjour, Katrin ! Vous‿avez', '@claire: Bonsoir, Katrin ! Vous‿avez');
    writeFileSync(lessonPath, lessonText);
  }
  return contentCopy;
}

describe('draft episodes (PRD v7.1 7.2)', () => {
  it('never generates draft audio without --allow-draft, and keeps drafts out of content/build/publish', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot, temporaryRoot } = createTemporaryFolders();
    const contentRoot = createContentWithDraftEpisode(temporaryRoot);
    const speechService = new FakeSpeechService();
    const buildReport = await buildContent({ contentRoot, cacheRoot, outputRoot, draftOutputRoot, speechService, renderPng: () => FAKE_PNG });

    expect(speechService.synthesizeCalls.some((call) => call.cleanText === DRAFT_ONLY_SENTENCE)).toBe(false);
    expect(buildReport.draftEpisodeIds).toEqual(['ep03']);
    expect(buildReport.missingDraftAudioCount).toBe(3);
    expect(buildReport.draftAudioFileCount).toBe(0);

    const publishedManifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    expect(publishedManifest.episodes.map((episode) => episode.id)).toEqual(['ep01', 'ep02']);
    expect(publishedManifest.isDraftPreview).toBeUndefined();
    expect(publishedManifest.assets.some((asset) => asset.path.includes('ep03'))).toBe(false);
    expect(publishedManifest.seasons[0]?.episodes.find((seasonEpisode) => seasonEpisode.episodeId === 'ep03')?.isPublished).toBe(false);

    const draftManifest = readDraftManifest(draftOutputRoot);
    expect(draftManifest.episodes.map((episode) => episode.id)).toEqual(['ep03']);
    const draftEpisode = episodeSchema.parse(JSON.parse(readFileSync(join(draftOutputRoot, 'episodes/ep03/episode.json'), 'utf8')));
    expect(draftEpisode.status).toBe('draft');
    // No draft audio file exists: the development build reads these sentences with the phone's voice.
    expect(draftManifest.assets.some((asset) => asset.path.startsWith('audio/'))).toBe(false);
  });

  it('--allow-draft (with --only) generates only the chosen draft audio, and only into content/build/drafts', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot, temporaryRoot } = createTemporaryFolders();
    const contentRoot = createContentWithDraftEpisode(temporaryRoot);
    const speechService = new FakeSpeechService();
    const buildReport = await buildContent({
      contentRoot,
      cacheRoot,
      outputRoot,
      draftOutputRoot,
      allowDraftAudio: true,
      onlyDraftSentencesContaining: 'bonsoir, katrin',
      speechService,
      renderPng: () => FAKE_PNG,
    });
    const draftSynthesizeCalls = speechService.synthesizeCalls.filter((call) => call.cleanText === DRAFT_ONLY_SENTENCE);
    expect(draftSynthesizeCalls.map((call) => call.speed)).toEqual(['normal', 'slow', 'natural']);
    expect(buildReport.draftAudioFileCount).toBe(3);

    const draftAudioPaths = readDraftManifest(draftOutputRoot).assets.filter((asset) => asset.path.startsWith('audio/')).map((asset) => asset.path);
    expect(draftAudioPaths).toHaveLength(3);
    const publishedManifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    expect(publishedManifest.assets.some((asset) => draftAudioPaths.includes(asset.path))).toBe(false);
  });

  it('calibrates a Katrins Satz with evaluation "reference" (spelling) like a Nachsprechen sentence', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot, temporaryRoot } = createTemporaryFolders();
    const contentRoot = createContentWithDraftEpisode(temporaryRoot);
    const draftLessonPath = join(contentRoot, 'episodes', 'ep03', readdirSync(join(contentRoot, 'episodes', 'ep03')).find((fileName) => fileName.startsWith('lesson-01')) as string);
    const spellingExercise = [
      'speaking:',
      '  - type: katrinsSatz',
      '    id: weber-buchstabieren',
      '    instructionGerman: "Buchstabier den Namen Weber auf Französisch."',
      '    evaluation: reference',
      '    acceptedAnswers:',
      '      - "Double V, E, B, E, R."',
    ].join('\n');
    writeFileSync(draftLessonPath, readFileSync(draftLessonPath, 'utf8').replace(/^speaking:/m, spellingExercise));
    const speechService = new FakeSpeechService();
    await buildContent({
      contentRoot,
      cacheRoot,
      outputRoot,
      draftOutputRoot,
      allowDraftAudio: true,
      onlyDraftSentencesContaining: 'Double V',
      speechService,
      renderPng: () => FAKE_PNG,
    });

    expect(speechService.synthesizeCalls.filter((call) => call.cleanText === 'Double V, E, B, E, R.' && call.audioFormat === 'mp3')).toHaveLength(3);
    expect(speechService.assessedReferences).toContain('Double V, E, B, E, R.');
    const draftLesson = lessonSchema.parse(JSON.parse(readFileSync(join(draftOutputRoot, 'episodes/ep03/lessons/ep03-l1.json'), 'utf8')));
    const spelling = draftLesson.speaking.find((exercise) => exercise.id.endsWith('weber-buchstabieren'));
    expect(spelling?.type === 'katrinsSatz' && spelling.evaluation).toBe('reference');
    expect(spelling?.type === 'katrinsSatz' && spelling.referenceWordScores?.map((wordScore) => wordScore.word)).toEqual(['Double', 'V', 'E', 'B', 'E', 'R']);
  });

  it('refuses --allow-draft without a draft folder and --only without --allow-draft', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot } = createTemporaryFolders();
    await expect(
      buildContent({ contentRoot: REAL_CONTENT_ROOT, cacheRoot, outputRoot, allowDraftAudio: true, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG }),
    ).rejects.toThrow(/nunca va a content\/build\/publish/);
    await expect(
      buildContent({ contentRoot: REAL_CONTENT_ROOT, cacheRoot, outputRoot, draftOutputRoot, onlyDraftSentencesContaining: 'Weber', speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG }),
    ).rejects.toThrow(/--allow-draft/);
  });

  it('content:publish refuses the draft folder and any episode with status draft — nothing is uploaded', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot, temporaryRoot } = createTemporaryFolders();
    const contentRoot = createContentWithDraftEpisode(temporaryRoot);
    await buildContent({ contentRoot, cacheRoot, outputRoot, draftOutputRoot, allowDraftAudio: true, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const contentStore = new InMemoryContentStore();
    await expect(publishContent({ publishRoot: draftOutputRoot, store: contentStore })).rejects.toThrow(/borradores/);

    // A draft episode smuggled into the publish folder is refused as well.
    const publishedManifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    const episodeTwoPath = join(outputRoot, 'episodes/ep02/episode.json');
    writeFileSync(episodeTwoPath, readFileSync(episodeTwoPath, 'utf8').replace('"status": "published"', '"status": "draft"'));
    writeFileSync(join(outputRoot, 'manifest.json'), JSON.stringify(publishedManifest));
    await expect(publishContent({ publishRoot: outputRoot, store: contentStore })).rejects.toThrow(/ep02 tiene status "draft"/);
    expect(contentStore.uploadOrder).toEqual([]);
  });

  it('the draft server only serves the manifest and the files it lists', async () => {
    const { cacheRoot, outputRoot, draftOutputRoot, temporaryRoot } = createTemporaryFolders();
    const contentRoot = createContentWithDraftEpisode(temporaryRoot);
    await buildContent({ contentRoot, cacheRoot, outputRoot, draftOutputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const draftManifest = readDraftManifest(draftOutputRoot);
    expect(draftFilePathForRequest(draftManifest, '/manifest.json')).toBe('manifest.json');
    expect(draftFilePathForRequest(draftManifest, '/episodes/ep03/episode.json?x=1')).toBe('episodes/ep03/episode.json');
    expect(draftFilePathForRequest(draftManifest, '/../publish/manifest.json')).toBeNull();
    expect(draftFilePathForRequest(draftManifest, '/episodes/ep02/episode.json')).toBeNull();
    expect(() => readDraftManifest(outputRoot)).toThrow(/no es un manifiesto de borradores/);
  });
});

describe('buildContent (Episodes 1 and 2, fake Azure)', () => {
  const EPISODES_ONE_AND_TWO = createContentWithEpisodesOneAndTwo();
  it('sends a character pitch to Azure for that character only (and nothing for the others)', async () => {
    const contentRoot = createContentWithEpisodesOneAndTwo();
    const charactersPath = join(contentRoot, 'characters.json');
    const characters = JSON.parse(readFileSync(charactersPath, 'utf8')) as { id: string; voicePitch?: string }[];
    writeFileSync(charactersPath, JSON.stringify(characters.map((character) => (character.id === 'laurent' ? { ...character, voicePitch: '+8%' } : character))));
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    const speechService = new FakeSpeechService();
    await buildContent({ contentRoot, cacheRoot, outputRoot, speechService, renderPng: () => FAKE_PNG });
    const henriCalls = speechService.synthesizeCalls.filter((call) => call.voiceName === 'fr-FR-HenriNeural' && call.audioFormat === 'mp3');
    expect(henriCalls.length).toBeGreaterThan(0);
    expect(henriCalls.every((call) => call.voicePitch === '+8%')).toBe(true);
    expect(speechService.synthesizeCalls.filter((call) => call.voiceName !== 'fr-FR-HenriNeural').some((call) => call.voicePitch)).toBe(false);
  });

  it('synthesizes every audio once, calibrates Nachsprechen and writes a consistent manifest', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    const speechService = new FakeSpeechService();
    const firstReport = await buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService, renderPng: () => FAKE_PNG, now: new Date('2026-12-04T12:00:00Z') });

    const mp3Calls = speechService.synthesizeCalls.filter((call) => call.audioFormat === 'mp3');
    expect(firstReport.synthesizedAudioCount).toBe(mp3Calls.length);
    expect(mp3Calls.some((call) => call.voiceName === 'fr-FR-HenriNeural' && call.cleanText.startsWith('Bonjour, madame !'))).toBe(true);
    expect(new Set(mp3Calls.map((call) => call.speed))).toEqual(new Set(['normal', 'slow', 'natural']));
    expect(speechService.assessedReferences).toContain('Ce matin, je suis allée à la boulangerie.');
    expect(firstReport.calibratedSentenceCount).toBe(11);

    const manifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    for (const asset of manifest.assets) {
      const fileBytes = readFileSync(join(outputRoot, asset.path));
      expect(sha256Hex(fileBytes)).toBe(asset.sha256);
      expect(fileBytes.byteLength).toBe(asset.bytes);
    }
    expect(manifest.contentVersion).toBe(firstReport.contentVersion);

    const lessonFour = lessonSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'episodes/ep01/lessons/ep01-l4.json'), 'utf8')));
    const nachsprechen = lessonFour.speaking.find((exercise) => exercise.type === 'nachsprechen');
    expect(nachsprechen?.type === 'nachsprechen' && nachsprechen.referenceUnreliableWords).toEqual(['boulangerie']);
    expect(nachsprechen?.type === 'nachsprechen' && nachsprechen.referenceWordScores.length).toBe(8);
    expect(lessonFour.scene.imagePath).toBe('images/ep01-l4-scene.png');
    expect(manifest.assets.some((asset) => asset.path === 'images/ep01-l4-scene.png')).toBe(true);
  });

  it('second build uses only the cache and produces the same content version', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    const firstReport = await buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const secondService = new FakeSpeechService();
    const secondReport = await buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService: secondService, renderPng: () => FAKE_PNG });
    expect(secondService.synthesizeCalls).toEqual([]);
    expect(secondReport.cachedAudioCount).toBe(firstReport.synthesizedAudioCount);
    expect(secondReport.contentVersion).toBe(firstReport.contentVersion);
    // and without Azure at all, everything still builds from the cache
    const offlineReport = await buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService: null, renderPng: () => FAKE_PNG });
    expect(offlineReport.contentVersion).toBe(firstReport.contentVersion);
  });

  it('only regenerates the audio of a changed sentence', async () => {
    const { cacheRoot, outputRoot, temporaryRoot } = createTemporaryFolders();
    const contentCopy = join(temporaryRoot, 'content');
    cpSync(EPISODES_ONE_AND_TWO, contentCopy, { recursive: true, filter: (sourcePath) => !sourcePath.includes(`${join('content', 'build')}`) });
    await buildContent({ contentRoot: contentCopy, cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const lessonPath = join(contentCopy, 'episodes/ep01/lesson-04-der-erste-tag.yaml');
    writeFileSync(lessonPath, readFileSync(lessonPath, 'utf8').replace('@claire: Je compren[ds].', '@claire: Ah, je compren[ds].'));
    const speechService = new FakeSpeechService();
    await buildContent({ contentRoot: contentCopy, cacheRoot, outputRoot, speechService, renderPng: () => FAKE_PNG });
    expect(speechService.synthesizeCalls.map((call) => `${call.speed}:${call.cleanText}`)).toEqual([
      'normal:Ah, je comprends. Bonne soirée, Katrin, à demain !',
      'slow:Ah, je comprends. Bonne soirée, Katrin, à demain !',
      'natural:Ah, je comprends. Bonne soirée, Katrin, à demain !',
    ]);
  });

  it('uses a final illustration when it exists', async () => {
    const { cacheRoot, outputRoot, temporaryRoot } = createTemporaryFolders();
    const contentCopy = join(temporaryRoot, 'content');
    cpSync(EPISODES_ONE_AND_TWO, contentCopy, { recursive: true, filter: (sourcePath) => !sourcePath.includes(`${join('content', 'build')}`) });
    mkdirSync(join(contentCopy, 'illustrations'), { recursive: true });
    writeFileSync(join(contentCopy, 'illustrations', 'ep01-l1-scene.webp'), 'final-art');
    await buildContent({ contentRoot: contentCopy, cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const lessonOne = lessonSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'episodes/ep01/lessons/ep01-l1.json'), 'utf8')));
    expect(lessonOne.scene.imagePath).toBe('images/ep01-l1-scene.webp');
    expect(readFileSync(join(outputRoot, 'images/ep01-l1-scene.webp'), 'utf8')).toBe('final-art');
  });

  it('fails clearly without Azure credentials and an empty cache, and on a voice Azure does not offer', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    await expect(buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService: null, renderPng: () => FAKE_PNG })).rejects.toThrow(/tools\/\.env\.local/);
    await expect(
      buildContent({ contentRoot: EPISODES_ONE_AND_TWO, cacheRoot, outputRoot, speechService: new FakeSpeechService(['fr-FR-DeniseNeural']), renderPng: () => FAKE_PNG }),
    ).rejects.toThrow(ContentBuildError);
  });
});

describe('reference calibration', () => {
  it('keeps word scores in order, Omission = 0, and lists words below 85 once', () => {
    const calibrationSummary = summarizeReferenceAssessment([
      { word: "l'école", accuracyScore: 94, errorType: 'None' },
      { word: 'matin', accuracyScore: 84.4, errorType: 'None' },
      { word: 'bus', accuracyScore: 99, errorType: 'Omission' },
      { word: 'euh', accuracyScore: 10, errorType: 'Insertion' },
      { word: 'Matin', accuracyScore: 60, errorType: 'None' },
    ]);
    expect(calibrationSummary.referenceWordScores).toEqual([
      { word: "l'école", accuracyScore: 94 },
      { word: 'matin', accuracyScore: 84 },
      { word: 'bus', accuracyScore: 0 },
      { word: 'Matin', accuracyScore: 60 },
    ]);
    expect(calibrationSummary.referenceUnreliableWords).toEqual(['matin', 'bus']);
  });
});

describe('AzureSpeechClient', () => {
  it('retries a 429 after Retry-After and never puts the key in errors', async () => {
    const fetchFunction = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('busy', { status: 429, headers: { 'Retry-After': '2' } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])))
      .mockResolvedValueOnce(new Response('bad voice', { status: 400 }));
    const sleptMilliseconds: number[] = [];
    const speechClient = new AzureSpeechClient(
      { subscriptionKey: 'secret-key-123', region: 'westeurope' },
      { fetchFunction, minimumMillisecondsBetweenRequests: 0, sleep: async (milliseconds) => void sleptMilliseconds.push(milliseconds) },
    );
    expect(await speechClient.synthesize('Bonjour !', 'fr-FR-DeniseNeural', 'slow', 'mp3')).toEqual(new Uint8Array([1, 2, 3]));
    expect(sleptMilliseconds).toEqual([2000]);
    const [requestUrl, requestInit] = fetchFunction.mock.calls[0] ?? [];
    expect(requestUrl).toBe('https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1');
    expect(String(requestInit?.body)).toContain('<prosody rate="-30%">Bonjour !</prosody>');
    const failure = speechClient.synthesize('Salut', 'fr-FR-Nope', 'normal', 'mp3');
    await expect(failure).rejects.toThrow(/HTTP 400/);
    await expect(failure).rejects.not.toThrow(/secret-key-123/);
  });
});

describe('placeholder image', () => {
  it('wraps the description and escapes XML', () => {
    expect(wrapText('uno dos tres cuatro', 8)).toEqual(['uno dos', 'tres', 'cuatro']);
    expect(buildPlaceholderSvg('A & B', 'C <D>', 0)).toContain('A &amp; B');
  });
  it('renders a real PNG', () => {
    const pngBytes = renderSvgToPng(buildPlaceholderSvg('In der Bäckerei', 'Mostrador con baguettes y croissants.', 1));
    expect([...pngBytes.slice(0, 4)]).toEqual([137, 80, 78, 71]);
  }, 30_000);
});

class InMemoryContentStore implements ContentStore {
  readonly objects = new Map<string, string>();
  readonly uploadOrder: string[] = [];
  constructor(readonly bucketName = 'francais-entdecken-content') {}
  async readText(objectKey: string) {
    return this.objects.get(objectKey) ?? null;
  }
  async uploadFile(objectKey: string, localFilePath: string) {
    this.objects.set(objectKey, readFileSync(localFilePath, 'utf8'));
    this.uploadOrder.push(objectKey);
  }
}

describe('publishContent', () => {
  it('uploads everything the first time, manifest last; nothing the second time; only changes afterwards', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    await buildContent({ contentRoot: createContentWithEpisodesOneAndTwo(), cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const contentStore = new InMemoryContentStore();

    const firstPublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    const manifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    expect(firstPublish.uploadedPaths).toHaveLength(manifest.assets.length);
    expect(contentStore.uploadOrder.at(-1)).toBe('content/v4/manifest.json');
    expect(contentStore.uploadOrder.every((objectKey) => objectKey.startsWith('content/v4/'))).toBe(true);

    const secondPublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    expect(secondPublish.uploadedPaths).toEqual([]);

    const changedLessonPath = join(outputRoot, 'episodes/ep01/lessons/ep01-l2.json');
    writeFileSync(changedLessonPath, readFileSync(changedLessonPath, 'utf8').replace('Plaudern mit Claire', 'Plaudern mit Claire!'));
    const changedManifest = { ...manifest, contentVersion: 'changed', assets: manifest.assets.map((asset) => (asset.path.endsWith('ep01-l2.json') ? { ...asset, sha256: sha256Hex(readFileSync(changedLessonPath)) } : asset)) };
    writeFileSync(join(outputRoot, 'manifest.json'), JSON.stringify(changedManifest));
    const thirdPublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    expect(thirdPublish.uploadedPaths).toEqual(['episodes/ep01/lessons/ep01-l2.json']);

    // A new APK only changes the release info (not contentVersion): the manifest must still go up.
    const uploadsBefore = contentStore.uploadOrder.length;
    writeFileSync(join(outputRoot, 'manifest.json'), JSON.stringify({ ...changedManifest, latestAppVersion: '9.9.0' }));
    const releasePublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    expect(releasePublish.uploadedPaths).toEqual([]);
    expect(contentStore.uploadOrder.slice(uploadsBefore)).toEqual(['content/v4/manifest.json']);
    expect(JSON.parse(contentStore.objects.get('content/v4/manifest.json') ?? '{}').latestAppVersion).toBe('9.9.0');
  });

  it('resumes an interrupted publish from the upload journal, uploads the manifest last and then forgets the journal', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    await buildContent({ contentRoot: createContentWithEpisodesOneAndTwo(), cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const manifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    const uploadJournalPath = join(mkdtempSync(join(tmpdir(), 'publish-journal-')), 'cache', 'publish-journal.txt');

    // R2 stops answering after three files (a 502 that outlasts the retries, or a closed terminal).
    const failingStore = new InMemoryContentStore();
    const workingUploadFile = failingStore.uploadFile.bind(failingStore);
    failingStore.uploadFile = async (objectKey: string, localFilePath: string) => {
      if (failingStore.uploadOrder.length >= 3) throw new Error('502: Bad Gateway');
      await workingUploadFile(objectKey, localFilePath);
    };
    await expect(publishContent({ publishRoot: outputRoot, store: failingStore, concurrentUploads: 1, uploadJournalPath })).rejects.toThrow('502');
    expect(failingStore.objects.has('content/v4/manifest.json')).toBe(false);
    expect(readFileSync(uploadJournalPath, 'utf8').trim().split('\n')).toHaveLength(3);

    const resumingStore = new InMemoryContentStore();
    const resumedPublish = await publishContent({ publishRoot: outputRoot, store: resumingStore, uploadJournalPath });
    expect(resumedPublish.resumedCount).toBe(3);
    expect(resumedPublish.uploadedPaths).toHaveLength(manifest.assets.length - 3);
    expect(resumingStore.uploadOrder.some((objectKey) => failingStore.uploadOrder.includes(objectKey))).toBe(false);
    expect(resumingStore.uploadOrder.at(-1)).toBe('content/v4/manifest.json');
    expect(existsSync(uploadJournalPath)).toBe(false);
  });

  it('publishes the release notes of a new APK, also when only their text changed', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    const contentRoot = createContentWithEpisodesOneAndTwo();
    const releaseInfo = { latestAppVersion: '1.2.0', minAppVersion: '1.0.0', apkDownloadUrl: '' };
    const contentStore = new InMemoryContentStore();
    const publishWithNote = async (change: string) => {
      writeFileSync(join(contentRoot, 'release.json'), JSON.stringify({ ...releaseInfo, releaseNotes: [{ version: '1.2.0', changes: [change] }] }));
      await buildContent({ contentRoot, cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
      await publishContent({ publishRoot: outputRoot, store: contentStore });
      return JSON.parse(contentStore.objects.get('content/v4/manifest.json') ?? '{}').releaseNotes;
    };
    expect(await publishWithNote('Neue Wörter.')).toEqual([{ version: '1.2.0', changes: ['Neue Wörter.'] }]);
    expect(await publishWithNote('Neue Wörter und Texte.')).toEqual([{ version: '1.2.0', changes: ['Neue Wörter und Texte.'] }]);
  });

  it('refreshes only the release info of the old content/v1, v2 and v3 manifests, so older APKs show the update notice', async () => {
    const { cacheRoot, outputRoot } = createTemporaryFolders();
    await buildContent({ contentRoot: createContentWithEpisodesOneAndTwo(), cacheRoot, outputRoot, speechService: new FakeSpeechService(), renderPng: () => FAKE_PNG });
    const localManifest = contentManifestSchema.parse(JSON.parse(readFileSync(join(outputRoot, 'manifest.json'), 'utf8')));
    const newReleaseInfo = { latestAppVersion: '1.1.0', minAppVersion: '1.1.0', apkDownloadUrl: 'https://example.invalid/apk-folder' };
    writeFileSync(join(outputRoot, 'manifest.json'), JSON.stringify({ ...localManifest, ...newReleaseInfo }));
    const contentStore = new InMemoryContentStore();
    const legacyManifest = { schemaVersion: 2, contentVersion: 'old', latestAppVersion: '1.0.0', minAppVersion: '1.0.0', apkDownloadUrl: '', episodes: [], assets: [] };
    contentStore.objects.set('content/v1/manifest.json', JSON.stringify(legacyManifest));
    const appOneOneManifest = { ...legacyManifest, schemaVersion: 3, seasons: [] };
    contentStore.objects.set('content/v2/manifest.json', JSON.stringify(appOneOneManifest));
    const appOneTwoManifest = { ...appOneOneManifest, schemaVersion: 4 };
    contentStore.objects.set('content/v3/manifest.json', JSON.stringify(appOneTwoManifest));

    const firstPublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    expect(firstPublish.legacyNoticeUpdated).toBe(true);
    expect(JSON.parse(contentStore.objects.get('content/v1/manifest.json') ?? '{}')).toEqual({ ...legacyManifest, ...newReleaseInfo });
    expect(contentStore.uploadOrder.filter((objectKey) => objectKey.startsWith('content/v1/'))).toEqual(['content/v1/manifest.json']);
    expect(JSON.parse(contentStore.objects.get('content/v2/manifest.json') ?? '{}')).toEqual({ ...appOneOneManifest, ...newReleaseInfo });
    // APK 1.2.x (season 1, content/v3/) learns about 1.3.0 the same way; its lessons stay untouched.
    expect(JSON.parse(contentStore.objects.get('content/v3/manifest.json') ?? '{}')).toEqual({ ...appOneTwoManifest, ...newReleaseInfo });
    expect(contentStore.uploadOrder.filter((objectKey) => objectKey.startsWith('content/v3/'))).toEqual(['content/v3/manifest.json']);

    const secondPublish = await publishContent({ publishRoot: outputRoot, store: contentStore });
    expect(secondPublish.legacyNoticeUpdated).toBe(false);
  });

  it('refuses any bucket other than the app bucket — never bodyli-backups', async () => {
    expect(() => assertAllowedBucket('bodyli-backups')).toThrow(/no permitido/);
    expect(() => assertAllowedBucket('another-bucket')).toThrow(/no permitido/);
    await expect(publishContent({ publishRoot: '.', store: new InMemoryContentStore('bodyli-backups') })).rejects.toThrow(/no permitido/);
  });
});
