/**
 * Downloads published content and activates it all-or-nothing (PRD 6.8).
 *
 * Storage is content-addressed: every file is stored as files/<sha256>.<ext>, and the ACTIVE
 * manifest maps each published path (e.g. "episodes/ep01/lessons/ep01-l1.json") to its hash.
 * A new version is downloaded next to the old one; only when every file is present, verified and
 * the lesson JSON is valid does a single write switch the active manifest. If anything fails, the
 * old manifest stays active and still points to complete files. Files no longer referenced by
 * the active manifest are removed at the start of the next sync (never while a lesson might be
 * playing them).
 *
 * The remote manifest is always read (it is small), so the release info for the new-APK notice
 * arrives even when the lessons did not change. Downloading lessons can wait for Wi-Fi, and content
 * that needs a newer app (minAppVersion) is never activated.
 *
 * Pure logic: storage, network and hashing are injected, so it is tested without Expo.
 */
import {
  contentManifestSchema,
  episodeSchema,
  lessonSchema,
  type ContentManifest,
  type ManifestAsset,
} from '@franzoesisch/content-schema';
import { isAppTooOldFor, releaseInfoOf, type ReleaseInfo } from './appUpdate';

export interface ContentFileStore {
  readActiveManifestText(): Promise<string | null>;
  /** Must replace the active manifest in one step (write to a temporary file, then rename). */
  writeActiveManifestText(manifestText: string): Promise<void>;
  hasStoredFile(storedFileName: string): Promise<boolean>;
  writeStoredFile(storedFileName: string, fileBytes: Uint8Array): Promise<void>;
  readStoredFileText(storedFileName: string): Promise<string>;
  listStoredFileNames(): Promise<string[]>;
  deleteStoredFile(storedFileName: string): Promise<void>;
}

export interface ContentSource {
  /** null = not reachable / not configured (no error to show beyond "offline"). */
  fetchManifestText(): Promise<string | null>;
  fetchFileBytes(relativePath: string): Promise<Uint8Array>;
}

export type Sha256Function = (fileBytes: Uint8Array) => Promise<string>;

export function storedFileNameFor(asset: Pick<ManifestAsset, 'path' | 'sha256'>): string {
  const extensionMatch = /\.[a-z0-9]+$/i.exec(asset.path);
  return `${asset.sha256}${extensionMatch ? extensionMatch[0].toLowerCase() : ''}`;
}

export function parseManifestText(manifestText: string | null): ContentManifest | null {
  if (!manifestText) return null;
  try {
    const parsedManifest = contentManifestSchema.safeParse(JSON.parse(manifestText));
    return parsedManifest.success ? parsedManifest.data : null;
  } catch {
    return null;
  }
}

/** Assets of the new manifest that are not stored yet (by hash, so renamed or reused files are free). */
export function selectMissingAssets(manifest: ContentManifest, storedFileNames: ReadonlySet<string>): ManifestAsset[] {
  const missingAssets = new Map<string, ManifestAsset>();
  for (const asset of manifest.assets) {
    const storedFileName = storedFileNameFor(asset);
    if (!storedFileNames.has(storedFileName)) missingAssets.set(storedFileName, asset);
  }
  return [...missingAssets.values()];
}

/** Stored files that the active manifest no longer references (older versions, interrupted downloads). */
export function selectUnreferencedFiles(activeManifest: ContentManifest, storedFileNames: readonly string[]): string[] {
  const referencedFileNames = new Set(activeManifest.assets.map(storedFileNameFor));
  return storedFileNames.filter((storedFileName) => !referencedFileNames.has(storedFileName));
}

export type ContentSyncResult =
  | { outcome: 'upToDate'; contentVersion: string; releaseInfo: ReleaseInfo }
  | { outcome: 'updated'; contentVersion: string; previousContentVersion: string | null; downloadedFileCount: number; releaseInfo: ReleaseInfo }
  /** New lessons are ready on the server, but downloads are only allowed over Wi-Fi right now. */
  | { outcome: 'waitingForWifi'; activeContentVersion: string | null; pendingBytes: number; releaseInfo: ReleaseInfo }
  /** The new content needs a newer app: nothing was downloaded, the current lessons stay. */
  | { outcome: 'appUpdateRequired'; activeContentVersion: string | null; releaseInfo: ReleaseInfo }
  /** Not reachable: keep using what is on the phone (activeContentVersion is null on a first start without internet). */
  | { outcome: 'offline'; activeContentVersion: string | null }
  | { outcome: 'failed'; activeContentVersion: string | null; failureReason: string };

export interface ContentSyncOptions {
  fileStore: ContentFileStore;
  contentSource: ContentSource;
  computeSha256: Sha256Function;
  /** Version of the installed app (e.g. "1.0.0"), compared with the manifest's minAppVersion. */
  appVersion: string;
  /** Asked only when files must be downloaded: false while "nur über WLAN" is on and there is no Wi-Fi. */
  isDownloadAllowed?: () => Promise<boolean>;
  concurrentDownloads?: number;
  onProgress?: (downloadedCount: number, totalCount: number) => void;
}

class IntegrityError extends Error {}

async function validateStructuredFiles(manifest: ContentManifest, fileStore: ContentFileStore): Promise<void> {
  const assetByPath = new Map(manifest.assets.map((asset) => [asset.path, asset]));
  const readValidatedJson = async (relativePath: string): Promise<unknown> => {
    const asset = assetByPath.get(relativePath);
    if (!asset) throw new IntegrityError(`${relativePath} fehlt im Manifest`);
    return JSON.parse(await fileStore.readStoredFileText(storedFileNameFor(asset)));
  };
  for (const episodeEntry of manifest.episodes) {
    const parsedEpisode = episodeSchema.safeParse(await readValidatedJson(episodeEntry.file));
    if (!parsedEpisode.success) throw new IntegrityError(`${episodeEntry.file}: ${parsedEpisode.error.message.slice(0, 300)}`);
    for (const lessonFile of episodeEntry.lessonFiles) {
      const parsedLesson = lessonSchema.safeParse(await readValidatedJson(lessonFile));
      if (!parsedLesson.success) throw new IntegrityError(`${lessonFile}: ${parsedLesson.error.message.slice(0, 300)}`);
    }
  }
}

/**
 * Runs one sync at a time. A second sync while one is running would clean up the files the first one is
 * still downloading (they are not in the active manifest yet) and both would fail: a call during a running
 * sync gets that sync's result instead (e.g. «Nach neuen Lektionen suchen» right after the start).
 */
export function createSingleFlightRunner<TaskResult>(): (startTask: () => Promise<TaskResult>) => Promise<TaskResult> {
  let runningTask: Promise<TaskResult> | null = null;
  return (startTask) => {
    if (runningTask) return runningTask;
    const startedTask = startTask().finally(() => {
      runningTask = null;
    });
    runningTask = startedTask;
    return startedTask;
  };
}

export async function synchronizeContent(options: ContentSyncOptions): Promise<ContentSyncResult> {
  const { fileStore, contentSource, computeSha256 } = options;
  const activeManifest = parseManifestText(await fileStore.readActiveManifestText());
  const activeContentVersion = activeManifest?.contentVersion ?? null;

  // Clean up files of older versions first: nothing is playing yet at this point.
  const storedFileNames = await fileStore.listStoredFileNames();
  if (activeManifest) {
    for (const unreferencedFile of selectUnreferencedFiles(activeManifest, storedFileNames)) await fileStore.deleteStoredFile(unreferencedFile);
  }

  let remoteManifestText: string | null;
  try {
    remoteManifestText = await contentSource.fetchManifestText();
  } catch (manifestError) {
    // The server answered with an error (e.g. 401: wrong token) → "failed"; no answer at all → "offline".
    const failureReason = manifestError instanceof Error ? manifestError.message : String(manifestError);
    return /HTTP \d{3}/.test(failureReason) ? { outcome: 'failed', activeContentVersion, failureReason } : { outcome: 'offline', activeContentVersion };
  }
  if (remoteManifestText === null) return { outcome: 'offline', activeContentVersion };
  const remoteManifest = parseManifestText(remoteManifestText);
  if (!remoteManifest) return { outcome: 'failed', activeContentVersion, failureReason: 'Manifest ungültig' };
  const releaseInfo = releaseInfoOf(remoteManifest);
  if (remoteManifest.contentVersion === activeContentVersion) return { outcome: 'upToDate', contentVersion: remoteManifest.contentVersion, releaseInfo };
  if (isAppTooOldFor(options.appVersion, remoteManifest)) return { outcome: 'appUpdateRequired', activeContentVersion, releaseInfo };

  const missingAssets = selectMissingAssets(remoteManifest, new Set(await fileStore.listStoredFileNames()));
  if (missingAssets.length > 0 && options.isDownloadAllowed && !(await options.isDownloadAllowed())) {
    const pendingBytes = missingAssets.reduce((byteSum, missingAsset) => byteSum + missingAsset.bytes, 0);
    return { outcome: 'waitingForWifi', activeContentVersion, pendingBytes, releaseInfo };
  }
  let downloadedCount = 0;
  options.onProgress?.(0, missingAssets.length);
  const pendingAssets = [...missingAssets];
  try {
    const downloadWorkers = Array.from({ length: Math.max(1, options.concurrentDownloads ?? 4) }, async () => {
      for (let nextAsset = pendingAssets.shift(); nextAsset; nextAsset = pendingAssets.shift()) {
        const fileBytes = await contentSource.fetchFileBytes(nextAsset.path);
        const actualSha256 = await computeSha256(fileBytes);
        if (actualSha256 !== nextAsset.sha256) throw new IntegrityError(`${nextAsset.path}: Prüfsumme stimmt nicht`);
        await fileStore.writeStoredFile(storedFileNameFor(nextAsset), fileBytes);
        downloadedCount++;
        options.onProgress?.(downloadedCount, missingAssets.length);
      }
    });
    await Promise.all(downloadWorkers);
    await validateStructuredFiles(remoteManifest, fileStore);
  } catch (syncError) {
    pendingAssets.length = 0; // stop the other download workers
    return { outcome: 'failed', activeContentVersion, failureReason: syncError instanceof Error ? syncError.message : String(syncError) };
  }

  await fileStore.writeActiveManifestText(remoteManifestText);
  return {
    outcome: 'updated',
    contentVersion: remoteManifest.contentVersion,
    previousContentVersion: activeContentVersion,
    downloadedFileCount: downloadedCount,
    releaseInfo,
  };
}
