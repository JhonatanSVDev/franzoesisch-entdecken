/**
 * npm run content:publish
 * Uploads content/build/publish/ to the app's own R2 bucket, under content/v4/. Only files whose
 * SHA-256 differs from the published manifest are uploaded; manifest.json goes last, so the app
 * never sees a manifest that points to files that are not there yet. Old files are not deleted
 * (a phone still on the previous manifest can finish its download).
 *
 * content/v4/ holds schema v5 (season 2, APK 1.3.0). Older APKs read older folders: 1.0.x content/v1/
 * (schema v2), 1.1.x content/v2/ (schema v3) and 1.2.x content/v3/ (schema v4, season 1). Those
 * manifests are kept as they are and only their release info is refreshed, so the old APKs show
 * «neue Version».
 *
 * Drafts (PRD v7.1 7.2) are never published: a manifest marked isDraftPreview (content/build/drafts)
 * or an episode with status "draft" stops the publication before anything is uploaded.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { contentManifestSchema, episodeSchema, type ContentManifest } from '@franzoesisch/content-schema';

/** The ONLY bucket this script may write to. */
export const CONTENT_BUCKET_NAME = 'francais-entdecken-content';
export const CONTENT_KEY_PREFIX = 'content/v4/';
/** Content for older APKs (1.0.x: schema v2, 1.1.x: schema v3, 1.2.x: schema v4). Never rewritten again, except its release info. */
export const LEGACY_CONTENT_KEY_PREFIXES = ['content/v1/', 'content/v2/', 'content/v3/'] as const;
const FORBIDDEN_BUCKET_PATTERN = /bodyli/i;

export function assertAllowedBucket(bucketName: string): void {
  if (FORBIDDEN_BUCKET_PATTERN.test(bucketName) || bucketName !== CONTENT_BUCKET_NAME) {
    throw new Error(`Bucket "${bucketName}" no permitido: el contenido solo se publica en "${CONTENT_BUCKET_NAME}".`);
  }
}

export const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
};

export function contentTypeFor(filePath: string): string {
  const contentType = CONTENT_TYPE_BY_EXTENSION[extname(filePath).toLowerCase()];
  if (!contentType) throw new Error(`Tipo de archivo no previsto: ${filePath}`);
  return contentType;
}

/** Where published content lives — wrangler in real use, an in-memory map in tests. */
export interface ContentStore {
  readonly bucketName: string;
  readText(objectKey: string): Promise<string | null>;
  uploadFile(objectKey: string, localFilePath: string, contentType: string): Promise<void>;
}

export interface PublishOptions {
  publishRoot: string;
  store: ContentStore;
  dryRun?: boolean;
  concurrentUploads?: number;
  /**
   * Local record of the files already uploaded for this manifest (one «prefix path sha256» per line),
   * so an interrupted publish resumes where it stopped instead of uploading thousands of files again.
   * Deleted once the manifest is up. Omit to upload every changed file.
   */
  uploadJournalPath?: string;
  log?: (message: string) => void;
}

export interface PublishReport {
  uploadedPaths: string[];
  /** Files an earlier, interrupted publish of this manifest already uploaded (from the upload journal). */
  resumedCount: number;
  unchangedCount: number;
  previousContentVersion: string | null;
  contentVersion: string;
  /** True when an old manifest (content/v1/ to content/v3/) got the new release info (update notice for old APKs). */
  legacyNoticeUpdated: boolean;
}

export function selectChangedAssets(localManifest: ContentManifest, remoteManifest: ContentManifest | null): ContentManifest['assets'] {
  const remoteHashByPath = new Map(remoteManifest?.assets.map((asset) => [asset.path, asset.sha256]) ?? []);
  return localManifest.assets.filter((asset) => remoteHashByPath.get(asset.path) !== asset.sha256);
}

export async function publishContent(options: PublishOptions): Promise<PublishReport> {
  assertAllowedBucket(options.store.bucketName);
  const log = options.log ?? (() => undefined);
  const localManifestPath = join(options.publishRoot, 'manifest.json');
  if (!existsSync(localManifestPath)) throw new Error('No hay nada que publicar: ejecuta antes npm run content:build.');
  const localManifest = contentManifestSchema.parse(JSON.parse(readFileSync(localManifestPath, 'utf8')));
  assertContainsNoDrafts(localManifest, options.publishRoot);

  const remoteManifestText = await options.store.readText(`${CONTENT_KEY_PREFIX}manifest.json`);
  const parsedRemoteManifest = remoteManifestText ? contentManifestSchema.safeParse(JSON.parse(remoteManifestText)) : null;
  const remoteManifest = parsedRemoteManifest?.success ? parsedRemoteManifest.data : null;

  const changedAssets = selectChangedAssets(localManifest, remoteManifest);
  const report: PublishReport = {
    uploadedPaths: [],
    resumedCount: 0,
    unchangedCount: localManifest.assets.length - changedAssets.length,
    previousContentVersion: remoteManifest?.contentVersion ?? null,
    contentVersion: localManifest.contentVersion,
    legacyNoticeUpdated: false,
  };
  for (const legacyContentKeyPrefix of LEGACY_CONTENT_KEY_PREFIXES) {
    if (await refreshLegacyReleaseInfo(options, localManifest, legacyContentKeyPrefix, log)) report.legacyNoticeUpdated = true;
  }
  // contentVersion ignores the release info (content/release.json): a new APK alone must still publish the manifest.
  const isReleaseInfoUnchanged =
    remoteManifest !== null &&
    remoteManifest.latestAppVersion === localManifest.latestAppVersion &&
    remoteManifest.minAppVersion === localManifest.minAppVersion &&
    remoteManifest.apkDownloadUrl === localManifest.apkDownloadUrl &&
    JSON.stringify(remoteManifest.releaseNotes ?? []) === JSON.stringify(localManifest.releaseNotes ?? []);
  if (changedAssets.length === 0 && remoteManifest?.contentVersion === localManifest.contentVersion && isReleaseInfoUnchanged) {
    log('Nada nuevo: el contenido publicado ya es esta versión.');
    return report;
  }

  log(`${changedAssets.length} archivo(s) nuevos o cambiados, ${report.unchangedCount} sin cambios.`);
  if (options.dryRun) {
    for (const changedAsset of changedAssets) log(`  (simulación) subiría ${changedAsset.path}`);
    report.uploadedPaths = changedAssets.map((asset) => asset.path);
    return report;
  }

  const journalLineOf = (asset: ContentManifest['assets'][number]): string => `${CONTENT_KEY_PREFIX} ${asset.path} ${asset.sha256}`;
  const journaledLines = new Set(
    options.uploadJournalPath && existsSync(options.uploadJournalPath) ? readFileSync(options.uploadJournalPath, 'utf8').split('\n').filter(Boolean) : [],
  );
  const pendingAssets = changedAssets.filter((asset) => !journaledLines.has(journalLineOf(asset)));
  report.resumedCount = changedAssets.length - pendingAssets.length;
  if (report.resumedCount > 0) log(`  ${report.resumedCount} ya subidos en un intento anterior; se retoma con ${pendingAssets.length}.`);
  if (options.uploadJournalPath) mkdirSync(dirname(options.uploadJournalPath), { recursive: true });
  const pendingCount = pendingAssets.length;
  const uploadWorkers = Array.from({ length: Math.max(1, options.concurrentUploads ?? 4) }, async () => {
    for (let nextAsset = pendingAssets.shift(); nextAsset; nextAsset = pendingAssets.shift()) {
      await options.store.uploadFile(`${CONTENT_KEY_PREFIX}${nextAsset.path}`, join(options.publishRoot, nextAsset.path), contentTypeFor(nextAsset.path));
      if (options.uploadJournalPath) appendFileSync(options.uploadJournalPath, `${journalLineOf(nextAsset)}\n`);
      report.uploadedPaths.push(nextAsset.path);
      if (report.uploadedPaths.length % 20 === 0) log(`  … ${report.uploadedPaths.length}/${pendingCount}`);
    }
  });
  await Promise.all(uploadWorkers);
  await options.store.uploadFile(`${CONTENT_KEY_PREFIX}manifest.json`, localManifestPath, contentTypeFor(localManifestPath));
  // The remote manifest now lists every file: the next publish compares against it.
  if (options.uploadJournalPath) rmSync(options.uploadJournalPath, { force: true });
  return report;
}

/**
 * PRD v7.1 7.2: draft episodes and their audio never reach R2. Refuses the draft preview manifest
 * (content/build/drafts) and any episode file whose status is not "published".
 */
export function assertContainsNoDrafts(localManifest: ContentManifest, publishRoot: string): void {
  if (localManifest.isDraftPreview) {
    throw new Error('Este manifiesto es de borradores (content/build/drafts): los borradores nunca se publican en R2.');
  }
  for (const manifestEpisode of localManifest.episodes) {
    const episode = episodeSchema.parse(JSON.parse(readFileSync(join(publishRoot, manifestEpisode.file), 'utf8')));
    if (episode.status !== 'published') {
      throw new Error(`El episodio ${episode.id} tiene status "${episode.status}": los borradores nunca se publican en R2.`);
    }
  }
}

/**
 * Copies latestAppVersion/minAppVersion/apkDownloadUrl into an old manifest (content/v1/ to content/v3/),
 * leaving everything else untouched, so the APKs that read it tell her to update.
 */
async function refreshLegacyReleaseInfo(
  options: PublishOptions,
  localManifest: ContentManifest,
  legacyContentKeyPrefix: string,
  log: (message: string) => void,
): Promise<boolean> {
  const legacyManifestKey = `${legacyContentKeyPrefix}manifest.json`;
  const legacyManifestText = await options.store.readText(legacyManifestKey);
  if (!legacyManifestText) return false;
  const legacyManifest: unknown = JSON.parse(legacyManifestText);
  if (!legacyManifest || typeof legacyManifest !== 'object') return false;
  const legacyReleaseInfo = legacyManifest as Record<string, unknown>;
  const isAlreadyCurrent =
    legacyReleaseInfo.latestAppVersion === localManifest.latestAppVersion &&
    legacyReleaseInfo.minAppVersion === localManifest.minAppVersion &&
    legacyReleaseInfo.apkDownloadUrl === localManifest.apkDownloadUrl;
  if (isAlreadyCurrent) return false;
  log(`Aviso para APKs antiguos: ${legacyManifestKey} → latestAppVersion ${localManifest.latestAppVersion}`);
  if (options.dryRun) return true;
  const updatedLegacyManifest = {
    ...legacyReleaseInfo,
    latestAppVersion: localManifest.latestAppVersion,
    minAppVersion: localManifest.minAppVersion,
    apkDownloadUrl: localManifest.apkDownloadUrl,
  };
  const temporaryFolder = mkdtempSync(join(tmpdir(), 'legacy-manifest-'));
  try {
    const temporaryManifestPath = join(temporaryFolder, 'manifest.json');
    writeFileSync(temporaryManifestPath, `${JSON.stringify(updatedLegacyManifest, null, 2)}\n`);
    await options.store.uploadFile(legacyManifestKey, temporaryManifestPath, contentTypeFor(temporaryManifestPath));
  } finally {
    rmSync(temporaryFolder, { recursive: true, force: true });
  }
  return true;
}

/** Runs wrangler (from worker/node_modules) directly with node: no shell, so paths are never re-parsed. */
/** Waits between upload attempts: R2's API answers a 502 now and then in a long upload. */
export const UPLOAD_RETRY_DELAYS_MS = [2_000, 10_000, 30_000] as const;

/**
 * Runs an idempotent operation (an R2 put of the same bytes) again after each failure, waiting
 * retryDelaysMs between attempts; the last error is thrown when every attempt failed.
 */
export async function withRetries<Result>(
  operation: () => Promise<Result>,
  retryDelaysMs: readonly number[] = UPLOAD_RETRY_DELAYS_MS,
  wait: (delayMs: number) => Promise<void> = (delayMs) => new Promise((resolveWait) => setTimeout(resolveWait, delayMs)),
): Promise<Result> {
  for (let attemptIndex = 0; ; attemptIndex += 1) {
    try {
      return await operation();
    } catch (operationError) {
      const retryDelayMs = retryDelaysMs[attemptIndex];
      if (retryDelayMs === undefined) throw operationError;
      await wait(retryDelayMs);
    }
  }
}

export class WranglerContentStore implements ContentStore {
  readonly bucketName = CONTENT_BUCKET_NAME;

  private readonly workerFolder: string;

  constructor(workerFolder: string) {
    assertAllowedBucket(this.bucketName);
    this.workerFolder = resolve(workerFolder);
  }

  private runWrangler(wranglerArguments: string[]): Promise<{ exitCode: number; standardOutput: string; standardError: string }> {
    const wranglerEntry = join(this.workerFolder, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
    return new Promise((resolveRun, rejectRun) => {
      const wranglerProcess = spawn(process.execPath, [wranglerEntry, ...wranglerArguments], { cwd: this.workerFolder, stdio: ['ignore', 'pipe', 'pipe'] });
      let standardOutput = '';
      let standardError = '';
      wranglerProcess.stdout.on('data', (outputChunk: Buffer) => (standardOutput += outputChunk.toString('utf8')));
      wranglerProcess.stderr.on('data', (outputChunk: Buffer) => (standardError += outputChunk.toString('utf8')));
      wranglerProcess.on('error', rejectRun);
      wranglerProcess.on('close', (exitCode) => resolveRun({ exitCode: exitCode ?? 1, standardOutput, standardError }));
    });
  }

  async readText(objectKey: string): Promise<string | null> {
    const runResult = await this.runWrangler(['r2', 'object', 'get', `${this.bucketName}/${objectKey}`, '--remote', '--pipe']);
    if (runResult.exitCode !== 0) {
      if (/does not exist|not found|404/i.test(runResult.standardError + runResult.standardOutput)) return null;
      throw new Error(`wrangler r2 object get falló: ${runResult.standardError.slice(0, 400)}`);
    }
    return runResult.standardOutput;
  }

  async uploadFile(objectKey: string, localFilePath: string, contentType: string): Promise<void> {
    await withRetries(async () => {
      const runResult = await this.runWrangler(['r2', 'object', 'put', `${this.bucketName}/${objectKey}`, '--file', localFilePath, '--content-type', contentType, '--remote']);
      if (runResult.exitCode !== 0) throw new Error(`No se pudo subir ${objectKey}: ${runResult.standardError.slice(0, 400)}`);
    });
  }
}
