/** Builds manifest.json: every published file with its SHA-256 and size, plus app-version info. */
import { createHash } from 'node:crypto';
import { CONTENT_SCHEMA_VERSION, contentManifestSchema, type ContentManifest, type ReleaseNote } from '@franzoesisch/content-schema';

export interface ReleaseInfo {
  latestAppVersion: string;
  minAppVersion: string;
  apkDownloadUrl: string;
  releaseNotes?: ReleaseNote[];
}

export interface PublishedFile {
  path: string;
  bytes: Uint8Array;
}

export function sha256Hex(fileBytes: Uint8Array | string): string {
  return createHash('sha256').update(fileBytes).digest('hex');
}

export function buildContentManifest(
  publishedFiles: readonly PublishedFile[],
  seasons: ContentManifest['seasons'],
  episodes: ContentManifest['episodes'],
  releaseInfo: ReleaseInfo,
  generatedAt: Date,
  placementFile?: string,
): ContentManifest {
  const assets = publishedFiles
    .map((publishedFile) => ({ path: publishedFile.path, sha256: sha256Hex(publishedFile.bytes), bytes: publishedFile.bytes.byteLength }))
    .sort((first, second) => first.path.localeCompare(second.path));
  // Same files → same version string, so an unchanged rebuild does not look like new content.
  const contentFingerprint = sha256Hex(assets.map((asset) => `${asset.path}:${asset.sha256}`).join('\n')).slice(0, 10);
  return contentManifestSchema.parse({
    schemaVersion: CONTENT_SCHEMA_VERSION,
    contentVersion: contentFingerprint,
    generatedAt: generatedAt.toISOString(),
    latestAppVersion: releaseInfo.latestAppVersion,
    minAppVersion: releaseInfo.minAppVersion,
    apkDownloadUrl: releaseInfo.apkDownloadUrl,
    ...(releaseInfo.releaseNotes ? { releaseNotes: releaseInfo.releaseNotes } : {}),
    seasons,
    episodes,
    ...(placementFile ? { placementFile } : {}),
    assets,
  });
}
