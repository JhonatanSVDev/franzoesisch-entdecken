import { shouldResumeSyncOnReturn, type ContentSyncResult } from '../content/contentSync';
import { createDownloadKeepAlive, KEEP_ALIVE_UPDATE_INTERVAL_MILLISECONDS, type DownloadKeepAliveNativeModule } from '../content/downloadKeepAlive';
import { germanTexts } from '../i18n/de';

class RecordingKeepAliveModule implements DownloadKeepAliveNativeModule {
  readonly calls: string[] = [];
  start(_title: string, text: string) {
    this.calls.push(`start ${text}`);
    return true;
  }
  update(_title: string, text: string) {
    this.calls.push(`update ${text}`);
    return true;
  }
  stop() {
    this.calls.push('stop');
    return true;
  }
}

const TEXTS = {
  title: germanTexts.content.downloadNotificationTitle,
  preparingText: germanTexts.content.downloadNotificationPreparing,
  progressText: germanTexts.content.downloadNotificationText,
};

describe('the download goes on while she uses other apps (notification)', () => {
  it('shows the notification at the first file to download, updates it at most once a second and removes it at the end', () => {
    const nativeModule = new RecordingKeepAliveModule();
    let now = 0;
    const keepAlive = createDownloadKeepAlive(nativeModule, TEXTS, () => now);
    keepAlive.reportProgress(1200, 5272);
    now += 300;
    keepAlive.reportProgress(1201, 5272);
    now += KEEP_ALIVE_UPDATE_INTERVAL_MILLISECONDS;
    keepAlive.reportProgress(1240, 5272);
    now += 10;
    keepAlive.reportProgress(5272, 5272);
    keepAlive.finish();
    expect(nativeModule.calls).toEqual(['start 1200 von 5272 Dateien', 'update 1240 von 5272 Dateien', 'update 5272 von 5272 Dateien', 'stop']);
  });

  it('on the first start shows the notification before the files are checked, then counts', () => {
    const nativeModule = new RecordingKeepAliveModule();
    let now = 0;
    const keepAlive = createDownloadKeepAlive(nativeModule, TEXTS, () => now);
    keepAlive.startBeforeChecking();
    now += 15_000;
    keepAlive.reportProgress(0, 5272);
    keepAlive.finish();
    expect(nativeModule.calls).toEqual(['start Gleich geht es los …', 'update 0 von 5272 Dateien', 'stop']);
  });

  it('shows nothing when there is nothing to download', () => {
    const nativeModule = new RecordingKeepAliveModule();
    const keepAlive = createDownloadKeepAlive(nativeModule, TEXTS);
    keepAlive.reportProgress(5272, 5272);
    keepAlive.reportProgress(0, 0);
    keepAlive.finish();
    expect(nativeModule.calls).toEqual([]);
  });

  it('never lets the notification break the download (no module, or the module throws)', () => {
    const withoutModule = createDownloadKeepAlive(null, TEXTS);
    expect(() => {
      withoutModule.reportProgress(1, 10);
      withoutModule.finish();
    }).not.toThrow();
    const brokenModule: DownloadKeepAliveNativeModule = {
      start: () => {
        throw new Error('ForegroundServiceStartNotAllowedException');
      },
      update: () => true,
      stop: () => true,
    };
    const keepAlive = createDownloadKeepAlive(brokenModule, TEXTS);
    expect(() => {
      keepAlive.reportProgress(1, 10);
      keepAlive.finish();
    }).not.toThrow();
  });

  it('tells her on the loading screen that she can use another app meanwhile', () => {
    expect(germanTexts.content.downloadingInBackgroundHint).toMatch(/andere App/);
  });
});

describe('back in the app, a download that broke off goes on', () => {
  const failed: ContentSyncResult = { outcome: 'failed', activeContentVersion: null, failureReason: 'Network request failed' };
  const offline: ContentSyncResult = { outcome: 'offline', activeContentVersion: 'v1' };
  const upToDate = { outcome: 'upToDate', contentVersion: 'v1' } as ContentSyncResult;

  it('tries again after a failed or offline sync', () => {
    expect(shouldResumeSyncOnReturn(failed, false)).toBe(true);
    expect(shouldResumeSyncOnReturn(offline, false)).toBe(true);
  });

  it('does nothing when all is on the phone, before the first sync, or after new content was switched on in this session', () => {
    expect(shouldResumeSyncOnReturn(upToDate, false)).toBe(false);
    expect(shouldResumeSyncOnReturn(null, false)).toBe(false);
    expect(shouldResumeSyncOnReturn(failed, true)).toBe(false);
  });
});
