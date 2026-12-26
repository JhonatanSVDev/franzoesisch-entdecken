/**
 * New APK notice (PRD 6.6). The remote manifest carries latestAppVersion, minAppVersion and the
 * download URL (content/release.json). Pure logic: version comparison and which notice to show.
 *
 * - app older than minAppVersion: new content needs a newer app → it is NOT activated, and a notice
 *   that cannot be hidden explains how to update (the lessons already on the phone keep working);
 * - app older than latestAppVersion: a friendly notice that can be hidden for that version;
 * - otherwise nothing.
 */
import type { ContentManifest, ReleaseNote } from '@franzoesisch/content-schema';
import { compareAppVersions } from './appVersions';
import { readableReleaseNotes, releaseNotesForUpdate } from './releaseNotes';

export { compareAppVersions } from './appVersions';

export type ReleaseInfo = Pick<ContentManifest, 'latestAppVersion' | 'minAppVersion' | 'apkDownloadUrl' | 'releaseNotes'>;

export function releaseInfoOf(manifest: ReleaseInfo): ReleaseInfo {
  const { latestAppVersion, minAppVersion, apkDownloadUrl } = manifest;
  const releaseNotes = readableReleaseNotes(manifest.releaseNotes);
  return { latestAppVersion, minAppVersion, apkDownloadUrl, ...(releaseNotes.length > 0 ? { releaseNotes } : {}) };
}

export function isAppTooOldFor(appVersion: string, releaseInfo: Pick<ReleaseInfo, 'minAppVersion'>): boolean {
  return compareAppVersions(appVersion, releaseInfo.minAppVersion) < 0;
}

export type AppUpdateNotice = { kind: 'none' } | { kind: 'optional' | 'required'; newVersion: string; downloadUrl: string | null; releaseNotes: ReleaseNote[] };

export function decideAppUpdateNotice(appVersion: string, releaseInfo: ReleaseInfo | null, dismissedVersion: string | null): AppUpdateNotice {
  if (!releaseInfo) return { kind: 'none' };
  const downloadUrl = /^https:\/\//i.test(releaseInfo.apkDownloadUrl.trim()) ? releaseInfo.apkDownloadUrl.trim() : null;
  const newVersion = compareAppVersions(releaseInfo.latestAppVersion, releaseInfo.minAppVersion) >= 0 ? releaseInfo.latestAppVersion : releaseInfo.minAppVersion;
  const releaseNotes = releaseNotesForUpdate(releaseInfo.releaseNotes ?? [], appVersion, newVersion);
  if (isAppTooOldFor(appVersion, releaseInfo)) return { kind: 'required', newVersion, downloadUrl, releaseNotes };
  if (compareAppVersions(appVersion, releaseInfo.latestAppVersion) < 0 && dismissedVersion !== releaseInfo.latestAppVersion) {
    return { kind: 'optional', newVersion: releaseInfo.latestAppVersion, downloadUrl, releaseNotes };
  }
  return { kind: 'none' };
}

export function isReleaseInfo(value: unknown): value is ReleaseInfo {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.latestAppVersion === 'string' && typeof candidate.minAppVersion === 'string' && typeof candidate.apkDownloadUrl === 'string';
}

/** "5,5" for 5 500 000 bytes (German decimal comma, at least 0,1). */
export function formatMegabytes(byteCount: number): string {
  return Math.max(0.1, byteCount / 1_000_000).toFixed(1).replace('.', ',');
}
