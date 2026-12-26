import type { ReleaseInfo } from '../content/appUpdate';
import { createReleaseInfoRefresher, RELEASE_INFO_MAXIMUM_AGE_MILLISECONDS } from '../content/releaseInfoRefresh';

const release = (latestAppVersion: string): ReleaseInfo => ({ latestAppVersion, minAppVersion: '1.0.0', apkDownloadUrl: 'https://example.invalid/apk' });

function createSetup() {
  const phone = { time: 1_000_000, stored: release('1.5.0') as ReleaseInfo | null, server: release('1.6.0') as ReleaseInfo | null };
  const fetchReleaseInfo = jest.fn(async () => phone.server);
  const refresher = createReleaseInfoRefresher({
    readStoredReleaseInfo: async () => phone.stored,
    fetchReleaseInfo,
    storeReleaseInfo: async (releaseInfo) => {
      phone.stored = releaseInfo;
    },
    now: () => phone.time,
  });
  const shownVersions: string[] = [];
  const comeBack = () => refresher.refreshOnReturn((releaseInfo) => shownVersions.push(releaseInfo.latestAppVersion));
  return { phone, fetchReleaseInfo, refresher, shownVersions, comeBack };
}

describe('new-APK notice when she comes back to an app that was never closed', () => {
  it('asks the server again when the last answer is a few hours old, and keeps the new answer', async () => {
    const { phone, refresher, shownVersions, comeBack } = createSetup();
    refresher.noteServerAnswer();
    phone.time += RELEASE_INFO_MAXIMUM_AGE_MILLISECONDS;
    await comeBack();
    expect(shownVersions).toEqual(['1.5.0', '1.6.0']);
    expect(phone.stored).toEqual(release('1.6.0'));
  });

  it('does not ask every time she switches between apps', async () => {
    const { phone, fetchReleaseInfo, refresher, comeBack } = createSetup();
    refresher.noteServerAnswer();
    phone.time += RELEASE_INFO_MAXIMUM_AGE_MILLISECONDS - 1;
    await comeBack();
    expect(fetchReleaseInfo).not.toHaveBeenCalled();
    phone.time += 1;
    await comeBack();
    await comeBack();
    expect(fetchReleaseInfo).toHaveBeenCalledTimes(1);
  });

  it('shows what the daily background check stored without asking the server', async () => {
    const { phone, fetchReleaseInfo, refresher, shownVersions, comeBack } = createSetup();
    refresher.noteServerAnswer();
    phone.stored = release('1.7.0');
    await comeBack();
    expect(shownVersions).toEqual(['1.7.0']);
    expect(fetchReleaseInfo).not.toHaveBeenCalled();
  });

  it('tries again on the next return when it was offline', async () => {
    const { phone, shownVersions, comeBack } = createSetup();
    phone.server = null;
    await comeBack();
    expect(shownVersions).toEqual(['1.5.0']);
    phone.server = release('1.6.0');
    await comeBack();
    expect(shownVersions).toEqual(['1.5.0', '1.5.0', '1.6.0']);
  });

  it('asks only once when she comes back twice while the answer is on its way', async () => {
    const { fetchReleaseInfo, comeBack } = createSetup();
    await Promise.all([comeBack(), comeBack()]);
    expect(fetchReleaseInfo).toHaveBeenCalledTimes(1);
  });

  it('asks again when the clock of the phone was set back', async () => {
    const { phone, fetchReleaseInfo, refresher, comeBack } = createSetup();
    refresher.noteServerAnswer();
    phone.time -= 60_000;
    await comeBack();
    expect(fetchReleaseInfo).toHaveBeenCalledTimes(1);
  });
});
