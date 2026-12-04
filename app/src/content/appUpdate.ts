/**
 * New APK notice (PRD 6.6). The remote manifest carries latestAppVersion, minAppVersion and the
 * download URL (content/release.json). Pure logic: version comparison and which notice to show.
 *
 * - app older than minAppVersion: new content needs a newer app → it is NOT activated, and a notice
 *   that cannot be hidden explains how to update (the lessons already on the phone keep working);
 * - app older than latestAppVersion: a friendly notice that can be hidden for that version;
 * - otherwise nothing.
 */
import type { ContentManifest } from '@franzoesisch/content-schema';

export type ReleaseInfo = Pick<ContentManifest, 'latestAppVersion' | 'minAppVersion' | 'apkDownloadUrl'>;

export function releaseInfoOf(manifest: ReleaseInfo): ReleaseInfo {
  return { latestAppVersion: manifest.latestAppVersion, minAppVersion: manifest.minAppVersion, apkDownloadUrl: manifest.apkDownloadUrl };
}

function versionParts(versionText: string): number[] {
  return versionText
    .trim()
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((versionPart) => {
      const parsedPart = Number.parseInt(versionPart, 10);
      return Number.isFinite(parsedPart) ? parsedPart : 0;
    });
}

/** Negative when first < second, 0 when equal, positive when first > second ("1.0.10" > "1.0.9"). */
export function compareAppVersions(firstVersion: string, secondVersion: string): number {
  const firstParts = versionParts(firstVersion);
  const secondParts = versionParts(secondVersion);
  for (let partIndex = 0; partIndex < 3; partIndex++) {
    const difference = (firstParts[partIndex] ?? 0) - (secondParts[partIndex] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function isAppTooOldFor(appVersion: string, releaseInfo: Pick<ReleaseInfo, 'minAppVersion'>): boolean {
  return compareAppVersions(appVersion, releaseInfo.minAppVersion) < 0;
}

export type AppUpdateNotice = { kind: 'none' } | { kind: 'optional' | 'required'; newVersion: string; downloadUrl: string | null };

export function decideAppUpdateNotice(appVersion: string, releaseInfo: ReleaseInfo | null, dismissedVersion: string | null): AppUpdateNotice {
  if (!releaseInfo) return { kind: 'none' };
  const downloadUrl = /^https:\/\//i.test(releaseInfo.apkDownloadUrl.trim()) ? releaseInfo.apkDownloadUrl.trim() : null;
  const newVersion = compareAppVersions(releaseInfo.latestAppVersion, releaseInfo.minAppVersion) >= 0 ? releaseInfo.latestAppVersion : releaseInfo.minAppVersion;
  if (isAppTooOldFor(appVersion, releaseInfo)) return { kind: 'required', newVersion, downloadUrl };
  if (compareAppVersions(appVersion, releaseInfo.latestAppVersion) < 0 && dismissedVersion !== releaseInfo.latestAppVersion) {
    return { kind: 'optional', newVersion: releaseInfo.latestAppVersion, downloadUrl };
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
