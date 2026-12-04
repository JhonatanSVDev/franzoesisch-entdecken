/**
 * npm run content:publish
 * Uploads content/build/publish/ to the app's own R2 bucket, under content/v1/. Only files whose
 * SHA-256 differs from the published manifest are uploaded; manifest.json goes last, so the app
 * never sees a manifest that points to files that are not there yet. Old files are not deleted
 * (a phone still on the previous manifest can finish its download).
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { contentManifestSchema, type ContentManifest } from '@franzoesisch/content-schema';

/** The ONLY bucket this script may write to. */
export const CONTENT_BUCKET_NAME = 'francais-entdecken-content';
export const CONTENT_KEY_PREFIX = 'content/v1/';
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
  log?: (message: string) => void;
}

export interface PublishReport {
  uploadedPaths: string[];
  unchangedCount: number;
  previousContentVersion: string | null;
  contentVersion: string;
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

  const remoteManifestText = await options.store.readText(`${CONTENT_KEY_PREFIX}manifest.json`);
  const parsedRemoteManifest = remoteManifestText ? contentManifestSchema.safeParse(JSON.parse(remoteManifestText)) : null;
  const remoteManifest = parsedRemoteManifest?.success ? parsedRemoteManifest.data : null;

  const changedAssets = selectChangedAssets(localManifest, remoteManifest);
  const report: PublishReport = {
    uploadedPaths: [],
    unchangedCount: localManifest.assets.length - changedAssets.length,
    previousContentVersion: remoteManifest?.contentVersion ?? null,
    contentVersion: localManifest.contentVersion,
  };
  // contentVersion ignores the release info (content/release.json): a new APK alone must still publish the manifest.
  const isReleaseInfoUnchanged =
    remoteManifest !== null &&
    remoteManifest.latestAppVersion === localManifest.latestAppVersion &&
    remoteManifest.minAppVersion === localManifest.minAppVersion &&
    remoteManifest.apkDownloadUrl === localManifest.apkDownloadUrl;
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

  const pendingAssets = [...changedAssets];
  const uploadWorkers = Array.from({ length: Math.max(1, options.concurrentUploads ?? 4) }, async () => {
    for (let nextAsset = pendingAssets.shift(); nextAsset; nextAsset = pendingAssets.shift()) {
      await options.store.uploadFile(`${CONTENT_KEY_PREFIX}${nextAsset.path}`, join(options.publishRoot, nextAsset.path), contentTypeFor(nextAsset.path));
      report.uploadedPaths.push(nextAsset.path);
      if (report.uploadedPaths.length % 20 === 0) log(`  … ${report.uploadedPaths.length}/${changedAssets.length}`);
    }
  });
  await Promise.all(uploadWorkers);
  await options.store.uploadFile(`${CONTENT_KEY_PREFIX}manifest.json`, localManifestPath, contentTypeFor(localManifestPath));
  return report;
}

/** Runs wrangler (from worker/node_modules) directly with node: no shell, so paths are never re-parsed. */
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
    const runResult = await this.runWrangler(['r2', 'object', 'put', `${this.bucketName}/${objectKey}`, '--file', localFilePath, '--content-type', contentType, '--remote']);
    if (runResult.exitCode !== 0) throw new Error(`No se pudo subir ${objectKey}: ${runResult.standardError.slice(0, 400)}`);
  }
}
