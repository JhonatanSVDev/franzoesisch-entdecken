import { createHash } from 'crypto';
import { CONTENT_SCHEMA_VERSION, type ContentManifest } from '@franzoesisch/content-schema';
import { loadContentLibrary } from '../content/contentLibrary';
import {
  createSingleFlightRunner,
  selectMissingAssets,
  selectUnreferencedFiles,
  storedFileNameFor,
  synchronizeContent,
  type ContentFileStore,
  type ContentSource,
} from '../content/contentSync';

const sha256 = async (fileBytes: Uint8Array) => createHash('sha256').update(fileBytes).digest('hex');
const encode = (fileText: string) => new TextEncoder().encode(fileText);
const APP_VERSION = '1.0.0';
const RELEASE_INFO = { latestAppVersion: '1.0.0', minAppVersion: '1.0.0', apkDownloadUrl: '' };

const spoken = (cleanText: string) => ({
  sentence: { cleanText, words: [{ leadingText: '', segments: [{ text: cleanText, isSilent: false }], trailingText: '', liaisonToNext: false }] },
  speakerId: 'katrin',
  audio: { normal: 'audio/aaaa.mp3', slow: 'audio/bbbb.mp3', natural: 'audio/cccc.mp3' },
});

function buildLessonJson(titleGerman: string) {
  return JSON.stringify({
    schemaVersion: CONTENT_SCHEMA_VERSION,
    id: 'ep01-l1',
    episodeId: 'ep01',
    order: 1,
    titleGerman,
    goalGerman: 'Ziel',
    skippableWithChallenge: false,
    scene: { illustration: 'ep01-l1-scene', description: 'x' },
    vocabulary: [],
    vocabularySituationGerman: 'Nachbarn',
    dialogue: [],
    microExplanation: { titleGerman: 'T', situationGerman: 'Sich vorstellen', bodyGerman: 'B' },
    kurzGeuebt: [],
    speaking: [{ type: 'nachsprechen', id: 'n1', instructionGerman: 'Sprich nach.', model: spoken('Bonjour !'), referenceUnreliableWords: [], referenceWordScores: [] }],
    miniGame: { type: 'zuordnen', id: 'g1', instructionGerman: 'Ordne zu.', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] },
    canDoChallenge: [],
    reviewItems: [],
  });
}

const EPISODE_JSON = JSON.stringify({
  schemaVersion: CONTENT_SCHEMA_VERSION,
  id: 'ep01',
  order: 1,
  titleFrench: 'Bonjour, Lyon !',
  titleGerman: 'Hallo, Lyon!',
  seasonId: 's1',
  level: 'A2',
  status: 'published',
  isWarmUp: true,
  markupStyle: 'full',
  lessonIds: ['ep01-l1'],
  closingCanDoGerman: 'Du kannst jetzt …',
  aiPractice: { promptGerman: 'Spiel Claire.', tipGerman: 'Tipp' },
  characters: [{ id: 'katrin', displayName: 'Katrin', voiceName: 'fr-FR-BrigitteNeural' }],
});

async function buildPublishedContent(contentVersion: string, files: Record<string, string>, releaseInfo = RELEASE_INFO) {
  const assets = await Promise.all(
    Object.entries(files).map(async ([path, fileText]) => ({ path, sha256: await sha256(encode(fileText)), bytes: encode(fileText).length })),
  );
  const manifest: ContentManifest = {
    schemaVersion: CONTENT_SCHEMA_VERSION,
    contentVersion,
    generatedAt: '2026-12-04T10:00:00.000Z',
    ...releaseInfo,
    seasons: [
      {
        id: 's1',
        order: 1,
        titleGerman: 'Ankommen in Lyon',
        episodes: [{ order: 1, episodeId: 'ep01', titleFrench: 'Bonjour, Lyon !', titleGerman: 'Hallo, Lyon!', level: 'A2', isPublished: true }],
      },
    ],
    episodes: [{ id: 'ep01', file: 'episodes/ep01/episode.json', lessonFiles: ['episodes/ep01/lessons/ep01-l1.json'] }],
    assets,
  };
  return { manifest, files };
}

class InMemoryFileStore implements ContentFileStore {
  activeManifestText: string | null = null;
  storedFiles = new Map<string, Uint8Array>();
  async readActiveManifestText() {
    return this.activeManifestText;
  }
  async writeActiveManifestText(manifestText: string) {
    this.activeManifestText = manifestText;
  }
  async hasStoredFile(storedFileName: string) {
    return this.storedFiles.has(storedFileName);
  }
  async writeStoredFile(storedFileName: string, fileBytes: Uint8Array) {
    this.storedFiles.set(storedFileName, fileBytes);
  }
  async readStoredFileText(storedFileName: string) {
    const fileBytes = this.storedFiles.get(storedFileName);
    if (!fileBytes) throw new Error(`missing ${storedFileName}`);
    return new TextDecoder().decode(fileBytes);
  }
  async listStoredFileNames() {
    return [...this.storedFiles.keys()];
  }
  async deleteStoredFile(storedFileName: string) {
    this.storedFiles.delete(storedFileName);
  }
}

function buildSource(published: { manifest: ContentManifest; files: Record<string, string> } | null, corruptPath?: string): ContentSource & { requestedPaths: string[] } {
  const requestedPaths: string[] = [];
  return {
    requestedPaths,
    async fetchManifestText() {
      if (!published) throw new Error('network down');
      return JSON.stringify(published.manifest);
    },
    async fetchFileBytes(relativePath: string) {
      requestedPaths.push(relativePath);
      const fileText = published?.files[relativePath];
      if (fileText === undefined) throw new Error('404');
      return encode(relativePath === corruptPath ? `${fileText} corrupted` : fileText);
    },
  };
}

const BASE_FILES = {
  'episodes/ep01/episode.json': EPISODE_JSON,
  'episodes/ep01/lessons/ep01-l1.json': buildLessonJson('Ankunft'),
  'audio/aaaa.mp3': 'mp3-normal',
  'audio/bbbb.mp3': 'mp3-slow',
  'audio/cccc.mp3': 'mp3-natural',
};

describe('content sync (PRD 6.8)', () => {
  it('downloads everything on the first start, verifies it and activates it', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    const progressCalls: [number, number][] = [];
    const syncResult = await synchronizeContent({
      fileStore,
      contentSource: buildSource(published),
      computeSha256: sha256, appVersion: APP_VERSION,
      onProgress: (downloadedCount, totalCount) => progressCalls.push([downloadedCount, totalCount]),
    });
    expect(syncResult).toEqual({ outcome: 'updated', contentVersion: 'v1', previousContentVersion: null, downloadedFileCount: 5, releaseInfo: RELEASE_INFO });
    expect(fileStore.storedFiles.size).toBe(5);
    expect(progressCalls.at(-1)).toEqual([5, 5]);
    const contentLibrary = await loadContentLibrary(JSON.parse(fileStore.activeManifestText ?? 'null'), (name) => fileStore.readStoredFileText(name), { includeDraftEpisodes: false });
    expect(contentLibrary.findLesson('ep01-l1')?.lesson.titleGerman).toBe('Ankunft');
    expect(contentLibrary.storedFileNameForPath('audio/aaaa.mp3')).toMatch(/^[0-9a-f]{64}\.mp3$/);
  });

  it('downloads only what changed and removes old files on the next sync', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const changedFiles = { ...BASE_FILES, 'episodes/ep01/lessons/ep01-l1.json': buildLessonJson('Ankunft in Lyon') };
    const contentSource = buildSource(await buildPublishedContent('v2', changedFiles));
    const syncResult = await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION });
    expect(syncResult.outcome).toBe('updated');
    expect(contentSource.requestedPaths).toEqual(['episodes/ep01/lessons/ep01-l1.json']);
    expect(fileStore.storedFiles.size).toBe(6); // the old lesson stays until the next sync
    await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION });
    expect(fileStore.storedFiles.size).toBe(5);
  });

  it('keeps the previous version when a file is corrupt (all or nothing)', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const activeBefore = fileStore.activeManifestText;
    const changedFiles = { ...BASE_FILES, 'audio/aaaa.mp3': 'new-mp3' };
    const syncResult = await synchronizeContent({
      fileStore,
      contentSource: buildSource(await buildPublishedContent('v2', changedFiles), 'audio/aaaa.mp3'),
      computeSha256: sha256, appVersion: APP_VERSION,
    });
    expect(syncResult).toMatchObject({ outcome: 'failed', activeContentVersion: 'v1' });
    expect(fileStore.activeManifestText).toBe(activeBefore);
  });

  it('keeps the previous version when a lesson does not match the schema', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const brokenFiles = { ...BASE_FILES, 'episodes/ep01/lessons/ep01-l1.json': `{"schemaVersion":${CONTENT_SCHEMA_VERSION}}` };
    const syncResult = await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v2', brokenFiles)), computeSha256: sha256, appVersion: APP_VERSION });
    expect(syncResult.outcome).toBe('failed');
    expect(JSON.parse(fileStore.activeManifestText ?? '{}').contentVersion).toBe('v1');
  });

  it('works offline with what is on the phone', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    expect(await synchronizeContent({ fileStore, contentSource: buildSource(null), computeSha256: sha256, appVersion: APP_VERSION })).toEqual({ outcome: 'offline', activeContentVersion: 'v1' });
    expect(await synchronizeContent({ fileStore: new InMemoryFileStore(), contentSource: buildSource(null), computeSha256: sha256, appVersion: APP_VERSION })).toEqual({
      outcome: 'offline',
      activeContentVersion: null,
    });
  });

  it('reports a server error (e.g. wrong token) as failed, not as offline', async () => {
    const rejectingSource: ContentSource = {
      fetchManifestText: async () => {
        throw new Error('manifest HTTP 401');
      },
      fetchFileBytes: async () => new Uint8Array(),
    };
    expect(await synchronizeContent({ fileStore: new InMemoryFileStore(), contentSource: rejectingSource, computeSha256: sha256, appVersion: APP_VERSION })).toEqual({
      outcome: 'failed',
      activeContentVersion: null,
      failureReason: 'manifest HTTP 401',
    });
  });

  it('reports up to date without downloading', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    await synchronizeContent({ fileStore, contentSource: buildSource(published), computeSha256: sha256, appVersion: APP_VERSION });
    const contentSource = buildSource(published);
    expect(await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION })).toEqual({ outcome: 'upToDate', contentVersion: 'v1', releaseInfo: RELEASE_INFO });
    expect(contentSource.requestedPaths).toEqual([]);
  });

  it('still reports the release info when only it changed (new APK notice)', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const newRelease = { latestAppVersion: '1.1.0', minAppVersion: '1.0.0', apkDownloadUrl: 'https://example.invalid/app.apk' };
    const syncResult = await synchronizeContent({
      fileStore,
      contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES, newRelease)),
      computeSha256: sha256,
      appVersion: APP_VERSION,
    });
    expect(syncResult).toEqual({ outcome: 'upToDate', contentVersion: 'v1', releaseInfo: newRelease });
  });

  it('does not activate content that needs a newer app, and keeps the current lessons', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const activeBefore = fileStore.activeManifestText;
    const newRelease = { latestAppVersion: '1.1.0', minAppVersion: '1.1.0', apkDownloadUrl: '' };
    const changedFiles = { ...BASE_FILES, 'episodes/ep01/lessons/ep01-l1.json': buildLessonJson('Neu') };
    const contentSource = buildSource(await buildPublishedContent('v2', changedFiles, newRelease));
    const syncResult = await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION });
    expect(syncResult).toEqual({ outcome: 'appUpdateRequired', activeContentVersion: 'v1', releaseInfo: newRelease });
    expect(contentSource.requestedPaths).toEqual([]);
    expect(fileStore.activeManifestText).toBe(activeBefore);
  });

  it('waits for Wi-Fi before downloading, unless downloading is allowed', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    const contentSource = buildSource(published);
    const waitingResult = await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION, isDownloadAllowed: async () => false });
    const totalBytes = published.manifest.assets.reduce((byteSum, asset) => byteSum + asset.bytes, 0);
    expect(waitingResult).toEqual({ outcome: 'waitingForWifi', activeContentVersion: null, pendingBytes: totalBytes, releaseInfo: RELEASE_INFO });
    expect(contentSource.requestedPaths).toEqual([]);
    expect(fileStore.activeManifestText).toBeNull();
    const allowedResult = await synchronizeContent({ fileStore, contentSource, computeSha256: sha256, appVersion: APP_VERSION, isDownloadAllowed: async () => true });
    expect(allowedResult.outcome).toBe('updated');
  });

  it('does not ask about Wi-Fi when nothing must be downloaded', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    await synchronizeContent({ fileStore, contentSource: buildSource(published), computeSha256: sha256, appVersion: APP_VERSION });
    const isDownloadAllowed = jest.fn(async () => false);
    const syncResult = await synchronizeContent({ fileStore, contentSource: buildSource(published), computeSha256: sha256, appVersion: APP_VERSION, isDownloadAllowed });
    expect(syncResult.outcome).toBe('upToDate');
    expect(isDownloadAllowed).not.toHaveBeenCalled();
  });

  it('names stored files by hash and finds missing and unreferenced ones', async () => {
    const { manifest } = await buildPublishedContent('v1', BASE_FILES);
    const firstAsset = manifest.assets[0]!;
    expect(storedFileNameFor({ path: 'audio/X.MP3', sha256: 'ab' })).toBe('ab.mp3');
    expect(selectMissingAssets(manifest, new Set([storedFileNameFor(firstAsset)]))).toHaveLength(4);
    expect(selectUnreferencedFiles([manifest], [storedFileNameFor(firstAsset), 'old.mp3', '.x.part'])).toEqual(['old.mp3', '.x.part']);
    expect(selectUnreferencedFiles([null, manifest], ['old.mp3'])).toEqual(['old.mp3']);
  });
});

describe('one sync at a time (a second sync would delete the running downloads)', () => {
  it('gives a call during a running sync the result of that sync instead of starting a second one', async () => {
    const runOneSyncAtATime = createSingleFlightRunner<string>();
    let finishRunningSync: (syncOutcome: string) => void = () => undefined;
    const startedSyncs: string[] = [];
    const firstCall = runOneSyncAtATime(() => {
      startedSyncs.push('start sync');
      return new Promise<string>((resolveSync) => {
        finishRunningSync = resolveSync;
      });
    });
    const secondCall = runOneSyncAtATime(async () => {
      startedSyncs.push('button sync');
      return 'button result';
    });
    finishRunningSync('updated');
    await expect(firstCall).resolves.toBe('updated');
    await expect(secondCall).resolves.toBe('updated');
    expect(startedSyncs).toEqual(['start sync']);
  });

  it('starts a new sync once the previous one has finished, also after a failure', async () => {
    const runOneSyncAtATime = createSingleFlightRunner<string>();
    await expect(runOneSyncAtATime(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    await expect(runOneSyncAtATime(async () => 'first')).resolves.toBe('first');
    await expect(runOneSyncAtATime(async () => 'second')).resolves.toBe('second');
  });
});

describe('an interrupted download resumes instead of starting again', () => {
  const NEW_SEASON_FILES = {
    ...BASE_FILES,
    'episodes/ep01/lessons/ep01-l1.json': buildLessonJson('Ankunft in Lyon'),
    'audio/dddd.mp3': 'mp3-new-1',
    'audio/eeee.mp3': 'mp3-new-2',
    'audio/ffff.mp3': 'mp3-new-3',
  };

  /** Like the phone when Android stops the app in the background: the network goes away after some files. */
  function sourceThatStopsAfter(published: { manifest: ContentManifest; files: Record<string, string> }, deliveredFileLimit: number) {
    const contentSource = buildSource(published);
    let deliveredFileCount = 0;
    return {
      ...contentSource,
      async fetchFileBytes(relativePath: string) {
        if (deliveredFileCount >= deliveredFileLimit) throw new Error('Network request failed');
        deliveredFileCount++;
        return contentSource.fetchFileBytes(relativePath);
      },
    };
  }

  it('keeps the files of the new version after an interruption and only downloads the rest (update of an installed app)', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const published = await buildPublishedContent('v2', NEW_SEASON_FILES);

    const interruptedResult = await synchronizeContent({
      fileStore,
      contentSource: sourceThatStopsAfter(published, 2),
      computeSha256: sha256, appVersion: APP_VERSION,
      concurrentDownloads: 1,
      fileRetryDelaysMilliseconds: [],
    });
    expect(interruptedResult).toMatchObject({ outcome: 'failed', activeContentVersion: 'v1' });
    expect(fileStore.storedFiles.size).toBe(7);

    const resumingSource = buildSource(published);
    const progressCalls: [number, number][] = [];
    const resumedResult = await synchronizeContent({
      fileStore,
      contentSource: resumingSource,
      computeSha256: sha256, appVersion: APP_VERSION,
      onProgress: (storedCount, totalCount) => progressCalls.push([storedCount, totalCount]),
    });
    expect(resumedResult).toMatchObject({ outcome: 'updated', contentVersion: 'v2', downloadedFileCount: 2 });
    expect(resumingSource.requestedPaths).toHaveLength(2);
    // The counter goes on from 6 of 8 (4 old files still in use + 2 new ones), not from 0.
    expect(progressCalls[0]).toEqual([6, 8]);
    expect(progressCalls.at(-1)).toEqual([8, 8]);
  });

  it('resumes the first download too, and counts what is already on the phone', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    await synchronizeContent({ fileStore, contentSource: sourceThatStopsAfter(published, 3), computeSha256: sha256, appVersion: APP_VERSION, concurrentDownloads: 1, fileRetryDelaysMilliseconds: [] });
    const progressCalls: [number, number][] = [];
    const resumedResult = await synchronizeContent({
      fileStore,
      contentSource: buildSource(published),
      computeSha256: sha256, appVersion: APP_VERSION,
      onProgress: (storedCount, totalCount) => progressCalls.push([storedCount, totalCount]),
    });
    expect(resumedResult).toMatchObject({ outcome: 'updated', downloadedFileCount: 2 });
    expect(progressCalls[0]).toEqual([3, 5]);
  });

  it('removes nothing while the server cannot be reached', async () => {
    const fileStore = new InMemoryFileStore();
    await synchronizeContent({ fileStore, contentSource: buildSource(await buildPublishedContent('v1', BASE_FILES)), computeSha256: sha256, appVersion: APP_VERSION });
    const published = await buildPublishedContent('v2', NEW_SEASON_FILES);
    await synchronizeContent({ fileStore, contentSource: sourceThatStopsAfter(published, 2), computeSha256: sha256, appVersion: APP_VERSION, concurrentDownloads: 1, fileRetryDelaysMilliseconds: [] });
    expect(await synchronizeContent({ fileStore, contentSource: buildSource(null), computeSha256: sha256, appVersion: APP_VERSION })).toMatchObject({ outcome: 'offline' });
    expect(fileStore.storedFiles.size).toBe(7);
  });

  it('tries a file again after a network error, but not after a missing file', async () => {
    const fileStore = new InMemoryFileStore();
    const published = await buildPublishedContent('v1', BASE_FILES);
    const flakySource = buildSource(published);
    let failedOnce = false;
    const result = await synchronizeContent({
      fileStore,
      contentSource: {
        ...flakySource,
        async fetchFileBytes(relativePath: string) {
          if (!failedOnce) {
            failedOnce = true;
            throw new Error('Network request failed');
          }
          return flakySource.fetchFileBytes(relativePath);
        },
      },
      computeSha256: sha256, appVersion: APP_VERSION,
      fileRetryDelaysMilliseconds: [1],
    });
    expect(result.outcome).toBe('updated');

    const missingFileSource = buildSource(published);
    let requestCount = 0;
    const missingResult = await synchronizeContent({
      fileStore: new InMemoryFileStore(),
      contentSource: {
        ...missingFileSource,
        async fetchFileBytes() {
          requestCount++;
          throw new Error('audio/aaaa.mp3: HTTP 404');
        },
      },
      computeSha256: sha256, appVersion: APP_VERSION,
      concurrentDownloads: 1,
      fileRetryDelaysMilliseconds: [1, 1],
    });
    expect(missingResult.outcome).toBe('failed');
    expect(requestCount).toBe(1);
  });
});
