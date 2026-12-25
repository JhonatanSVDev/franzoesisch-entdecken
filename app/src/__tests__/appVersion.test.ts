import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const repositoryRoot = join(__dirname, '..', '..', '..');
const readJson = (relativePath: string): Record<string, unknown> => JSON.parse(readFileSync(join(repositoryRoot, relativePath), 'utf8')) as Record<string, unknown>;

/** Version 1.4.0 (bar at the bottom, dictionary, word list, locked «Weiter»): app.json, package.json and the update notice agree. */
describe('app version 1.4.0', () => {
  const expoConfig = readJson('app/app.json').expo as { version: string; android: { versionCode: number } };
  const releaseInfo = readJson('content/release.json') as { latestAppVersion: string; minAppVersion: string };

  it('is the same in app.json, package.json and content/release.json', () => {
    expect(expoConfig.version).toBe('1.4.0');
    expect(readJson('app/package.json').version).toBe(expoConfig.version);
    expect(releaseInfo.latestAppVersion).toBe(expoConfig.version);
  });

  it('raises the Android versionCode, so the new APK installs over 1.3.4 (versionCode 9)', () => {
    expect(expoConfig.android.versionCode).toBe(10);
  });

  it('does not force older APKs to update: 1.1.x, 1.2.x and 1.3.x keep working with their own content and only see «neue Version»', () => {
    expect(releaseInfo.minAppVersion).toBe('1.1.0');
  });
});
