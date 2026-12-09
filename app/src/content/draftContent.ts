/**
 * Draft episodes for the development build (PRD v7.1 7.2).
 *
 * Scripts not yet reviewed by a native speaker are never published to R2. On the computer,
 * `npm run content:build` writes them to content/build/drafts and `npm run content:serve-drafts`
 * serves them on port 8790; `adb reverse tcp:8790 tcp:8790` lets the phone reach them as
 * http://localhost:8790. Only the development build (__DEV__) asks for them; the release APK never
 * does, and its content library drops any draft episode anyway.
 *
 * Draft files are stored apart from the published content (their own folder, named by hash), so the
 * published content's clean-up and all-or-nothing activation never see them. Missing audio is normal
 * for drafts: the player falls back to the phone's French voice.
 *
 * Pure logic: network, storage and hashing are injected.
 */
import { contentManifestSchema, type ContentManifest } from '@franzoesisch/content-schema';
import { readLoadedEpisode, type DraftContent, type LoadedEpisode } from './contentLibrary';
import { storedFileNameFor, type Sha256Function } from './contentSync';

/** True only in the development build. Release APKs (and their JS bundle) are built with __DEV__ = false. */
export const ARE_DRAFT_EPISODES_INCLUDED: boolean = typeof __DEV__ !== 'undefined' && __DEV__;

export const DEFAULT_DRAFT_CONTENT_URL = 'http://localhost:8790';

export interface DraftContentSource {
  /** null = the draft server is not running (normal: then there are simply no drafts). */
  fetchManifestText(): Promise<string | null>;
  fetchFileBytes(relativePath: string): Promise<Uint8Array>;
}

export interface DraftFileStore {
  /** The draft manifest of the last successful load: drafts stay playable while the computer is off. */
  readSavedManifestText(): Promise<string | null>;
  writeSavedManifestText(manifestText: string): Promise<void>;
  hasFile(storedFileName: string): Promise<boolean>;
  writeFile(storedFileName: string, fileBytes: Uint8Array): Promise<void>;
  readFileText(storedFileName: string): Promise<string>;
  fileUri(storedFileName: string): string;
}

export type DraftLoadResult =
  /** source "saved": the server was not reachable, the drafts of the last load are used. */
  | { outcome: 'loaded'; source: 'server' | 'saved'; draftContent: DraftContent; downloadedFileCount: number }
  | { outcome: 'noDraftServer' }
  | { outcome: 'failed'; failureReason: string };

export function parseDraftManifestText(manifestText: string): ContentManifest {
  const draftManifest = contentManifestSchema.parse(JSON.parse(manifestText));
  if (!draftManifest.isDraftPreview) throw new Error('kein Entwurfs-Manifest (isDraftPreview fehlt)');
  return draftManifest;
}

export async function loadDraftContent(contentSource: DraftContentSource, fileStore: DraftFileStore, computeSha256: Sha256Function): Promise<DraftLoadResult> {
  let manifestText: string | null;
  try {
    manifestText = await contentSource.fetchManifestText();
  } catch {
    manifestText = null;
  }
  const source = manifestText === null ? 'saved' : 'server';
  manifestText ??= await fileStore.readSavedManifestText().catch(() => null);
  if (manifestText === null) return { outcome: 'noDraftServer' };
  try {
    const draftManifest = parseDraftManifestText(manifestText);
    let downloadedFileCount = 0;
    for (const asset of draftManifest.assets) {
      const storedFileName = storedFileNameFor(asset);
      if (await fileStore.hasFile(storedFileName)) continue;
      const fileBytes = await contentSource.fetchFileBytes(asset.path);
      if ((await computeSha256(fileBytes)) !== asset.sha256) throw new Error(`${asset.path}: Prüfsumme stimmt nicht`);
      await fileStore.writeFile(storedFileName, fileBytes);
      downloadedFileCount += 1;
    }
    const storedFileNameByPath = new Map(draftManifest.assets.map((asset) => [asset.path, storedFileNameFor(asset)]));
    const readJsonAtPath = async (relativePath: string): Promise<unknown> => {
      const storedFileName = storedFileNameByPath.get(relativePath);
      if (!storedFileName) throw new Error(`${relativePath} fehlt im Entwurfs-Manifest`);
      return JSON.parse(await fileStore.readFileText(storedFileName));
    };
    const draftEpisodes: LoadedEpisode[] = [];
    for (const episodeEntry of draftManifest.episodes) {
      const loadedEpisode = await readLoadedEpisode(episodeEntry, readJsonAtPath);
      if (loadedEpisode.episode.status === 'draft') draftEpisodes.push(loadedEpisode);
    }
    const fileUriByPath = new Map([...storedFileNameByPath].map(([relativePath, storedFileName]) => [relativePath, fileStore.fileUri(storedFileName)]));
    if (source === 'server') await fileStore.writeSavedManifestText(manifestText);
    return { outcome: 'loaded', source, draftContent: { episodes: draftEpisodes, fileUriByPath }, downloadedFileCount };
  } catch (draftError) {
    return { outcome: 'failed', failureReason: draftError instanceof Error ? draftError.message : String(draftError) };
  }
}
