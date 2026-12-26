/**
 * What each app version brings, in German (content/release.json, sent with the manifest). The notice shows
 * the versions she does not have yet; «Was ist neu?» in the settings shows the ones she already has.
 */
import type { ReleaseNote } from '@franzoesisch/content-schema';
import { compareAppVersions } from './appVersions';

/** The notice stays short, even for an app that skipped many versions. */
export const MAXIMUM_VERSIONS_IN_NOTICE = 3;

/** The learner's phone had 1.3.4 when the app began to explain its updates (1.5.1): she reads about 1.4.0 and later. */
export const LAST_VERSION_BEFORE_EXPLANATIONS = '1.3.4';

function isReleaseNote(value: unknown): value is ReleaseNote {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.version === 'string' && Array.isArray(candidate.changes) && candidate.changes.every((change) => typeof change === 'string');
}

/** Unreadable notes are left out: they must never hide the update notice itself. */
export function readableReleaseNotes(value: unknown): ReleaseNote[] {
  return Array.isArray(value) ? value.filter(isReleaseNote).map(({ version, changes }) => ({ version, changes })) : [];
}

function newestFirst(releaseNotes: readonly ReleaseNote[]): ReleaseNote[] {
  return [...releaseNotes].sort((first, second) => compareAppVersions(second.version, first.version));
}

export function releaseNotesForUpdate(releaseNotes: readonly ReleaseNote[], installedVersion: string, newVersion: string): ReleaseNote[] {
  return newestFirst(releaseNotes)
    .filter(({ version }) => compareAppVersions(version, installedVersion) > 0 && compareAppVersions(version, newVersion) <= 0)
    .slice(0, MAXIMUM_VERSIONS_IN_NOTICE);
}

/** After an update: what came since the last version she read about, until she taps «Alles klar». */
export function releaseNotesAfterUpdate(releaseNotes: readonly ReleaseNote[], installedVersion: string, lastExplainedVersion: string): ReleaseNote[] {
  return releaseNotesForUpdate(releaseNotes, lastExplainedVersion || LAST_VERSION_BEFORE_EXPLANATIONS, installedVersion);
}

export function releaseNotesUpTo(releaseNotes: readonly ReleaseNote[], installedVersion: string): ReleaseNote[] {
  return newestFirst(releaseNotes).filter(({ version }) => compareAppVersions(version, installedVersion) <= 0);
}
