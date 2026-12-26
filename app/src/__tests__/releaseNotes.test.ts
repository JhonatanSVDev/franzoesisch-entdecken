import { decideAppUpdateNotice, releaseInfoOf } from '../content/appUpdate';
import { MAXIMUM_VERSIONS_IN_NOTICE, readableReleaseNotes, releaseNotesAfterUpdate, releaseNotesForUpdate, releaseNotesUpTo } from '../content/releaseNotes';
import { DEFAULT_APP_SETTINGS, isValidSettingValue } from '../persistence/settingsRepository';
import publishedRelease from '../../../content/release.json';

const note = (version: string) => ({ version, changes: [`Neu in ${version}`] });
const releaseNotes = ['1.5.0', '1.10.0', '1.6.0', '1.4.0'].map(note);
const versionsOf = (notes: { version: string }[]) => notes.map(({ version }) => version);

describe('what each app version brings', () => {
  it('shows in the notice every version she does not have yet, newest first', () => {
    expect(versionsOf(releaseNotesForUpdate(releaseNotes, '1.4.0', '1.10.0'))).toEqual(['1.10.0', '1.6.0', '1.5.0']);
    expect(versionsOf(releaseNotesForUpdate(releaseNotes, '1.6.0', '1.10.0'))).toEqual(['1.10.0']);
  });

  it('leaves out versions that are not offered yet', () => {
    expect(versionsOf(releaseNotesForUpdate(releaseNotes, '1.4.0', '1.6.0'))).toEqual(['1.6.0', '1.5.0']);
  });

  it('keeps the notice short when many versions were skipped', () => {
    expect(releaseNotesForUpdate(releaseNotes, '1.0.0', '1.10.0')).toHaveLength(MAXIMUM_VERSIONS_IN_NOTICE);
  });

  it('explains 1.4.0, 1.5.0 and 1.5.1 after the update from 1.3.4', () => {
    const { lastExplainedAppVersion } = DEFAULT_APP_SETTINGS;
    expect(versionsOf(releaseNotesAfterUpdate(publishedRelease.releaseNotes, '1.5.1', lastExplainedAppVersion))).toEqual(['1.5.1', '1.5.0', '1.4.0']);
  });

  it('explains each later version on its own, and nothing once she has read it', () => {
    expect(versionsOf(releaseNotesAfterUpdate(releaseNotes, '1.6.0', '1.5.0'))).toEqual(['1.6.0']);
    expect(releaseNotesAfterUpdate(releaseNotes, '1.6.0', '1.6.0')).toEqual([]);
    expect(isValidSettingValue('lastExplainedAppVersion', '1.6.0')).toBe(true);
    expect(isValidSettingValue('lastExplainedAppVersion', 5)).toBe(false);
  });

  it('shows in the settings only the versions she already has', () => {
    expect(versionsOf(releaseNotesUpTo(releaseNotes, '1.5.0'))).toEqual(['1.5.0', '1.4.0']);
  });

  it('keeps the update notice when the notes are missing or unreadable', () => {
    expect(readableReleaseNotes('text')).toEqual([]);
    expect(readableReleaseNotes([null, { version: '1.6.0' }, { version: '1.6.0', changes: [1] }, note('1.5.0')])).toEqual([note('1.5.0')]);
    const releaseInfo = { latestAppVersion: '1.6.0', minAppVersion: '1.0.0', apkDownloadUrl: '' };
    const unreadableNotes = 'text' as unknown as ReturnType<typeof readableReleaseNotes>;
    expect(decideAppUpdateNotice('1.5.0', releaseInfoOf({ ...releaseInfo, releaseNotes: unreadableNotes }), null)).toMatchObject({ kind: 'optional', releaseNotes: [] });
    expect(decideAppUpdateNotice('1.5.0', releaseInfoOf({ ...releaseInfo, releaseNotes: [note('1.6.0')] }), null)).toMatchObject({ kind: 'optional', releaseNotes: [note('1.6.0')] });
  });
});
