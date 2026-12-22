/**
 * Keeps a lesson download going while the learner uses other apps: while files are downloaded, a
 * foreground service (native module DownloadKeepAlive, Android) shows «Lektionen werden geladen –
 * 1234 von 5272 Dateien», so Android keeps the app and its network alive. Without the module (tests,
 * Expo Go) nothing happens and the download just runs while the app is open.
 *
 * Pure logic: the native module and the clock are injected.
 */
export interface DownloadKeepAliveNativeModule {
  start(title: string, text: string, storedCount: number, totalCount: number): boolean;
  update(title: string, text: string, storedCount: number, totalCount: number): boolean;
  stop(): boolean;
}

export interface DownloadKeepAliveTexts {
  title: string;
  /** While the server list is read and the phone's files are checked (no counter yet). */
  preparingText: string;
  progressText: (storedCount: number, totalCount: number) => string;
}

export interface DownloadKeepAlive {
  /**
   * First start: shows the notification right away, while the app is surely on screen (Android does
   * not allow starting it from the background, and checking the files takes a few seconds).
   */
  startBeforeChecking(): void;
  /** Called with every progress step of the sync; starts the notification at the first missing file. */
  reportProgress(storedCount: number, totalCount: number): void;
  /** Always called when the sync ends (finished, failed or offline): removes the notification. */
  finish(): void;
}

/** Android throttles notification updates; once a second is enough for a counter. */
export const KEEP_ALIVE_UPDATE_INTERVAL_MILLISECONDS = 1000;

export function createDownloadKeepAlive(
  nativeModule: DownloadKeepAliveNativeModule | null,
  texts: DownloadKeepAliveTexts,
  currentTimeMilliseconds: () => number = Date.now,
): DownloadKeepAlive {
  let hasStarted = false;
  let lastUpdateTime = Number.NEGATIVE_INFINITY;
  return {
    startBeforeChecking() {
      if (!nativeModule || hasStarted) return;
      hasStarted = true;
      lastUpdateTime = Number.NEGATIVE_INFINITY;
      safely(() => nativeModule.start(texts.title, texts.preparingText, 0, 0));
    },
    reportProgress(storedCount, totalCount) {
      if (!nativeModule || totalCount <= 0) return;
      const isComplete = storedCount >= totalCount;
      if (!hasStarted) {
        // Nothing to download (or the last file just arrived): no notification at all.
        if (isComplete) return;
        hasStarted = true;
        lastUpdateTime = currentTimeMilliseconds();
        safely(() => nativeModule.start(texts.title, texts.progressText(storedCount, totalCount), storedCount, totalCount));
        return;
      }
      const now = currentTimeMilliseconds();
      if (!isComplete && now - lastUpdateTime < KEEP_ALIVE_UPDATE_INTERVAL_MILLISECONDS) return;
      lastUpdateTime = now;
      safely(() => nativeModule.update(texts.title, texts.progressText(storedCount, totalCount), storedCount, totalCount));
    },
    finish() {
      if (!nativeModule || !hasStarted) return;
      hasStarted = false;
      safely(() => nativeModule.stop());
    },
  };
}

/** The notification is a help, never a reason for the download to fail. */
function safely(nativeCall: () => unknown): void {
  try {
    nativeCall();
  } catch {
    // ignore: the download goes on without the notification
  }
}
