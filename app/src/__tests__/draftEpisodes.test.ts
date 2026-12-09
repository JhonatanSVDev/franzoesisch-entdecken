import { createHash } from 'crypto';
import { CONTENT_SCHEMA_VERSION, type ContentManifest, type EpisodeStatus } from '@franzoesisch/content-schema';
import { contentFileUriFor, isEpisodeStatusVisible, loadContentLibrary, mergeDraftEpisodes, type ContentLibrary } from '../content/contentLibrary';
import { storedFileNameFor } from '../content/contentSync';
import { loadDraftContent, type DraftContentSource, type DraftFileStore } from '../content/draftContent';
import { buildSeasonOverviews } from '../episode/seasonOverview';

const sha256 = async (fileBytes: Uint8Array) => createHash('sha256').update(fileBytes).digest('hex');
const encode = (fileText: string) => new TextEncoder().encode(fileText);
const RELEASE_INFO = { latestAppVersion: '1.2.0', minAppVersion: '1.0.0', apkDownloadUrl: '' };
const RELEASE_BUILD = { includeDraftEpisodes: false };
const DEVELOPMENT_BUILD = { includeDraftEpisodes: true };

const spoken = (cleanText: string, audioPrefix: string) => ({
  sentence: { cleanText, words: [{ leadingText: '', segments: [{ text: cleanText, isSilent: false }], trailingText: '', liaisonToNext: false }] },
  speakerId: 'katrin',
  audio: { normal: `audio/${audioPrefix}1.mp3`, slow: `audio/${audioPrefix}2.mp3`, natural: `audio/${audioPrefix}3.mp3` },
});

function lessonJson(episodeId: string) {
  return JSON.stringify({
    schemaVersion: CONTENT_SCHEMA_VERSION,
    id: `${episodeId}-l1`,
    episodeId,
    order: 1,
    titleGerman: `Lektion von ${episodeId}`,
    goalGerman: 'Ziel',
    skippableWithChallenge: false,
    scene: { illustration: `${episodeId}-l1-scene`, description: 'x' },
    vocabulary: [],
    vocabularySituationGerman: 'Bahnhof',
    dialogue: [],
    microExplanation: { titleGerman: 'T', situationGerman: 'Unterwegs', bodyGerman: 'B' },
    kurzGeuebt: [],
    speaking: [{ type: 'nachsprechen', id: 'n1', instructionGerman: 'Sprich nach.', model: spoken('Un aller-retour.', episodeId), referenceUnreliableWords: [], referenceWordScores: [] }],
    miniGame: { type: 'zuordnen', id: 'g1', instructionGerman: 'Ordne zu.', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] },
    canDoChallenge: [],
    reviewItems: [],
  });
}

function episodeJson(episodeId: string, order: number, status: EpisodeStatus) {
  return JSON.stringify({
    schemaVersion: CONTENT_SCHEMA_VERSION,
    id: episodeId,
    order,
    titleFrench: `Épisode ${order}`,
    titleGerman: `Episode ${order}`,
    seasonId: 's1',
    level: 'A2+',
    status,
    isWarmUp: false,
    markupStyle: 'light',
    lessonIds: [`${episodeId}-l1`],
    closingCanDoGerman: 'Du kannst jetzt …',
    aiPractice: { promptGerman: 'Spiel Thomas.', tipGerman: 'Tipp' },
    characters: [{ id: 'katrin', displayName: 'Katrin', voiceName: 'fr-FR-BrigitteNeural' }],
  });
}

const SEASONS: ContentManifest['seasons'] = [
  {
    id: 's1',
    order: 1,
    titleGerman: 'Ankommen in Lyon',
    episodes: [
      { order: 2, episodeId: 'ep02', titleFrench: 'Un samedi au marché', titleGerman: 'Ein Samstag auf dem Markt', level: 'A2+', isPublished: true },
      { order: 3, episodeId: 'ep03', titleFrench: 'Un petit problème à la gare', titleGerman: 'Ein kleines Problem am Bahnhof', level: 'A2+', isPublished: false },
    ],
  },
];

async function buildManifest(episodeStatuses: Record<string, EpisodeStatus>, isDraftPreview = false) {
  const files: Record<string, string> = {};
  for (const [episodeId, status] of Object.entries(episodeStatuses)) {
    files[`episodes/${episodeId}/episode.json`] = episodeJson(episodeId, Number(episodeId.slice(2)), status);
    files[`episodes/${episodeId}/lessons/${episodeId}-l1.json`] = lessonJson(episodeId);
  }
  const assets = await Promise.all(Object.entries(files).map(async ([path, fileText]) => ({ path, sha256: await sha256(encode(fileText)), bytes: encode(fileText).length })));
  const manifest: ContentManifest = {
    schemaVersion: CONTENT_SCHEMA_VERSION,
    contentVersion: 'v-test',
    generatedAt: '2026-12-09T10:00:00.000Z',
    ...RELEASE_INFO,
    seasons: SEASONS,
    episodes: Object.keys(episodeStatuses).map((episodeId) => ({
      id: episodeId,
      file: `episodes/${episodeId}/episode.json`,
      lessonFiles: [`episodes/${episodeId}/lessons/${episodeId}-l1.json`],
    })),
    assets,
    ...(isDraftPreview ? { isDraftPreview: true as const } : {}),
  };
  return { manifest, files };
}

async function loadLibrary(episodeStatuses: Record<string, EpisodeStatus>, libraryOptions: { includeDraftEpisodes: boolean }): Promise<ContentLibrary> {
  const { manifest, files } = await buildManifest(episodeStatuses);
  const fileTextByStoredName = new Map(manifest.assets.map((asset) => [storedFileNameFor(asset), files[asset.path] as string]));
  return loadContentLibrary(manifest, async (storedFileName) => fileTextByStoredName.get(storedFileName) as string, libraryOptions);
}

class InMemoryDraftFileStore implements DraftFileStore {
  savedManifestText: string | null = null;
  files = new Map<string, Uint8Array>();
  async readSavedManifestText() {
    return this.savedManifestText;
  }
  async writeSavedManifestText(manifestText: string) {
    this.savedManifestText = manifestText;
  }
  async hasFile(storedFileName: string) {
    return this.files.has(storedFileName);
  }
  async writeFile(storedFileName: string, fileBytes: Uint8Array) {
    this.files.set(storedFileName, fileBytes);
  }
  async readFileText(storedFileName: string) {
    return new TextDecoder().decode(this.files.get(storedFileName));
  }
  fileUri(storedFileName: string) {
    return `file:///draft-content/files/${storedFileName}`;
  }
}

function draftServer(published: { manifest: ContentManifest; files: Record<string, string> } | null, corruptPath?: string): DraftContentSource {
  return {
    async fetchManifestText() {
      if (!published) throw new Error('connection refused');
      return JSON.stringify(published.manifest);
    },
    async fetchFileBytes(relativePath: string) {
      const fileText = published?.files[relativePath] ?? '';
      return encode(relativePath === corruptPath ? `${fileText}!` : fileText);
    },
  };
}

describe('draft episodes: release vs development build (PRD v7.1 7.2)', () => {
  it('only the development build shows drafts', () => {
    expect(isEpisodeStatusVisible('published', RELEASE_BUILD.includeDraftEpisodes)).toBe(true);
    expect(isEpisodeStatusVisible('draft', RELEASE_BUILD.includeDraftEpisodes)).toBe(false);
    expect(isEpisodeStatusVisible('draft', DEVELOPMENT_BUILD.includeDraftEpisodes)).toBe(true);
  });

  it('the release library drops a draft episode even if it arrives with the published content', async () => {
    const releaseLibrary = await loadLibrary({ ep02: 'published', ep03: 'draft' }, RELEASE_BUILD);
    expect(releaseLibrary.episodes.map(({ episode }) => episode.id)).toEqual(['ep02']);
    expect(releaseLibrary.findLesson('ep03-l1')).toBeNull();
    const developmentLibrary = await loadLibrary({ ep02: 'published', ep03: 'draft' }, DEVELOPMENT_BUILD);
    expect(developmentLibrary.episodes.map(({ episode }) => episode.id)).toEqual(['ep02', 'ep03']);
  });

  it('release: episodes 3–6 stay «Bald verfügbar»; development: playable with «Entwurf»', async () => {
    const publishedLibrary = await loadLibrary({ ep02: 'published' }, RELEASE_BUILD);
    const draftFileStore = new InMemoryDraftFileStore();
    const draftLoad = await loadDraftContent(draftServer(await buildManifest({ ep03: 'draft' }, true)), draftFileStore, sha256);
    if (draftLoad.outcome !== 'loaded') throw new Error(`expected loaded, got ${draftLoad.outcome}`);

    const releaseLibrary = mergeDraftEpisodes(publishedLibrary, draftLoad.draftContent, RELEASE_BUILD);
    const releaseOverview = buildSeasonOverviews(releaseLibrary.manifest.seasons, releaseLibrary.episodes, new Map())[0]?.episodes;
    expect(releaseOverview?.map((episodeOverview) => [episodeOverview.seasonEpisode.episodeId, episodeOverview.status, episodeOverview.isDraft])).toEqual([
      ['ep02', 'notStarted', false],
      ['ep03', 'comingSoon', false],
    ]);

    const developmentLibrary = mergeDraftEpisodes(publishedLibrary, draftLoad.draftContent, DEVELOPMENT_BUILD);
    const developmentOverview = buildSeasonOverviews(developmentLibrary.manifest.seasons, developmentLibrary.episodes, new Map())[0]?.episodes;
    expect(developmentOverview?.map((episodeOverview) => [episodeOverview.seasonEpisode.episodeId, episodeOverview.status, episodeOverview.isDraft])).toEqual([
      ['ep02', 'notStarted', false],
      ['ep03', 'notStarted', true],
    ]);
    expect(developmentLibrary.findLesson('ep03-l1')?.episode.status).toBe('draft');
    // Draft files resolve to the draft folder; a missing draft audio is null (the phone's voice reads it).
    const draftEpisodePath = 'episodes/ep03/episode.json';
    expect(contentFileUriFor(developmentLibrary, draftEpisodePath, (storedFileName) => `file:///content/files/${storedFileName}`)).toMatch(/^file:\/\/\/draft-content\/files\//);
    expect(contentFileUriFor(developmentLibrary, 'audio/ep031.mp3', (storedFileName) => storedFileName)).toBeNull();
  });

  it('a published episode wins over a draft with the same id', async () => {
    const publishedLibrary = await loadLibrary({ ep02: 'published' }, DEVELOPMENT_BUILD);
    const draftLoad = await loadDraftContent(draftServer(await buildManifest({ ep02: 'draft' }, true)), new InMemoryDraftFileStore(), sha256);
    if (draftLoad.outcome !== 'loaded') throw new Error('expected loaded');
    const mergedLibrary = mergeDraftEpisodes(publishedLibrary, draftLoad.draftContent, DEVELOPMENT_BUILD);
    expect(mergedLibrary.episodes.map(({ episode }) => [episode.id, episode.status])).toEqual([['ep02', 'published']]);
  });

  it('without the draft server: the drafts of the last load, or none', async () => {
    const draftFileStore = new InMemoryDraftFileStore();
    expect((await loadDraftContent(draftServer(null), draftFileStore, sha256)).outcome).toBe('noDraftServer');

    await loadDraftContent(draftServer(await buildManifest({ ep03: 'draft' }, true)), draftFileStore, sha256);
    const offlineLoad = await loadDraftContent(draftServer(null), draftFileStore, sha256);
    expect(offlineLoad.outcome === 'loaded' && offlineLoad.source).toBe('saved');
    expect(offlineLoad.outcome === 'loaded' && offlineLoad.draftContent.episodes.map(({ episode }) => episode.id)).toEqual(['ep03']);
  });

  it('refuses a manifest that is not a draft preview, a corrupt file, and published episodes from the draft server', async () => {
    const publishedManifestLoad = await loadDraftContent(draftServer(await buildManifest({ ep03: 'draft' }, false)), new InMemoryDraftFileStore(), sha256);
    expect(publishedManifestLoad.outcome).toBe('failed');
    const corruptLoad = await loadDraftContent(draftServer(await buildManifest({ ep03: 'draft' }, true), 'episodes/ep03/episode.json'), new InMemoryDraftFileStore(), sha256);
    expect(corruptLoad.outcome === 'failed' && corruptLoad.failureReason).toMatch(/Prüfsumme/);
    const mixedLoad = await loadDraftContent(draftServer(await buildManifest({ ep03: 'draft', ep04: 'published' }, true)), new InMemoryDraftFileStore(), sha256);
    expect(mixedLoad.outcome === 'loaded' && mixedLoad.draftContent.episodes.map(({ episode }) => episode.id)).toEqual(['ep03']);
  });
});
