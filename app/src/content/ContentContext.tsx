/**
 * Loads the active content at start-up and checks the Worker for a newer version.
 * - Content on the phone: the app is usable at once; a newer version is downloaded in the
 *   background and shown after activation.
 * - Nothing on the phone yet (first start): a loading screen with progress; without internet,
 *   a friendly German message with "try again".
 * - «Nur über WLAN herunterladen»: downloads wait for Wi-Fi; the learner can still load now.
 * - Every server answer carries the release info (new APK); content that needs a newer app is not
 *   activated (PRD 6.6), the lessons already on the phone keep working.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isWorkerConfigured } from '../api/workerClient';
import { useDebugLog } from '../debug/debugLog';
import { setContentVersionForErrorLog } from '../persistence/errorLogRepository';
import { useSettings } from '../settings/SettingsContext';
import { decideAppUpdateNotice, releaseInfoOf, type AppUpdateNotice, type ReleaseInfo } from './appUpdate';
import { loadContentLibrary, type ContentLibrary } from './contentLibrary';
import { parseManifestText, synchronizeContent, type ContentSyncResult } from './contentSync';
import { installedAppVersion, isOnUnmeteredConnection } from './deviceState';
import {
  computeSha256WithExpoCrypto,
  expoContentFileStore,
  readStoredReleaseInfo,
  storedFileUri,
  workerContentSource,
  writeStoredReleaseInfo,
} from './expoContentStorage';

export type ContentLoadState =
  | { status: 'loading' }
  | { status: 'downloading'; downloadedCount: number; totalCount: number }
  | { status: 'ready'; library: ContentLibrary }
  | { status: 'unavailable'; reason: 'offline' | 'failed' | 'notConfigured' | 'appUpdateRequired' }
  | { status: 'unavailable'; reason: 'waitingForWifi'; pendingBytes: number };

export interface CheckForNewContentOptions {
  /** «Trotzdem jetzt laden»: download now even if «Nur über WLAN» is on and there is no Wi-Fi. */
  ignoreWifiOnly?: boolean;
}

interface ContentContextValue {
  loadState: ContentLoadState;
  lastSyncResult: ContentSyncResult | null;
  /** Checks the Worker for new content; resolves with the result (for the settings screen). */
  checkForNewContent: (checkOptions?: CheckForNewContentOptions) => Promise<ContentSyncResult>;
  /** Which new-APK notice to show (optional notices can be hidden per version). */
  appUpdateNotice: AppUpdateNotice;
  /** True after new lessons were activated in the background, until the learner closes the notice. */
  hasFreshContentNotice: boolean;
  dismissFreshContentNotice: () => void;
  /** file:// URI of a published path (audio/…, images/…), or null when it is not stored. */
  resolveContentUri: (relativePath: string) => string | null;
}

const ContentContext = createContext<ContentContextValue | null>(null);

async function loadActiveLibrary(): Promise<ContentLibrary | null> {
  const activeManifest = parseManifestText(await expoContentFileStore.readActiveManifestText());
  if (!activeManifest) return null;
  try {
    return await loadContentLibrary(activeManifest, expoContentFileStore.readStoredFileText);
  } catch {
    return null;
  }
}

/** Release info seen last time; falls back to the one inside the active manifest. */
async function loadLastKnownReleaseInfo(): Promise<ReleaseInfo | null> {
  const storedReleaseInfo = await readStoredReleaseInfo();
  if (storedReleaseInfo) return storedReleaseInfo;
  const activeManifest = parseManifestText(await expoContentFileStore.readActiveManifestText());
  return activeManifest ? releaseInfoOf(activeManifest) : null;
}

function unavailableStateFor(syncResult: ContentSyncResult): ContentLoadState {
  if (!isWorkerConfigured()) return { status: 'unavailable', reason: 'notConfigured' };
  switch (syncResult.outcome) {
    case 'waitingForWifi':
      return { status: 'unavailable', reason: 'waitingForWifi', pendingBytes: syncResult.pendingBytes };
    case 'appUpdateRequired':
      return { status: 'unavailable', reason: 'appUpdateRequired' };
    case 'offline':
      return { status: 'unavailable', reason: 'offline' };
    default:
      return { status: 'unavailable', reason: 'failed' };
  }
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [loadState, setLoadState] = useState<ContentLoadState>({ status: 'loading' });
  const [lastSyncResult, setLastSyncResult] = useState<ContentSyncResult | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseInfo | null>(null);
  const [hasFreshContentNotice, setHasFreshContentNotice] = useState(false);
  const { appSettings, areSettingsLoaded } = useSettings();
  // Read inside runSync through a ref, so changing the setting does not start a new sync.
  const isWifiOnlyRef = useRef(appSettings.isWifiOnlyDownloadEnabled);
  useEffect(() => {
    isWifiOnlyRef.current = appSettings.isWifiOnlyDownloadEnabled;
  }, [appSettings.isWifiOnlyDownloadEnabled]);
  const loadStateRef = useRef(loadState);
  useEffect(() => {
    loadStateRef.current = loadState;
    setContentVersionForErrorLog(loadState.status === 'ready' ? loadState.library.contentVersion : null);
  }, [loadState]);
  const { addDebugLogEntry } = useDebugLog();

  /** hasActiveContent: pass it when the state was set in the same tick (the ref is only updated on render). */
  const runSync = useCallback(async (hasActiveContent?: boolean, checkOptions: CheckForNewContentOptions = {}): Promise<ContentSyncResult> => {
    const hadContent = hasActiveContent ?? loadStateRef.current.status === 'ready';
    if (!hadContent) setLoadState({ status: 'loading' });
    const syncStartTime = Date.now();
    const syncResult = await synchronizeContent({
      fileStore: expoContentFileStore,
      contentSource: workerContentSource,
      computeSha256: computeSha256WithExpoCrypto,
      appVersion: installedAppVersion(),
      isDownloadAllowed: async () => checkOptions.ignoreWifiOnly === true || !isWifiOnlyRef.current || (await isOnUnmeteredConnection()),
      onProgress: (downloadedCount, totalCount) => {
        if (!hadContent && totalCount > 0) setLoadState({ status: 'downloading', downloadedCount, totalCount });
      },
    });
    setLastSyncResult(syncResult);
    if ('releaseInfo' in syncResult) {
      setReleaseInfo(syncResult.releaseInfo);
      writeStoredReleaseInfo(syncResult.releaseInfo).catch(() => undefined);
    }
    addDebugLogEntry({
      cardName: 'Inhalte · Synchronisierung',
      usedMode: 'online',
      latencyMilliseconds: Date.now() - syncStartTime,
      succeeded: syncResult.outcome === 'upToDate' || syncResult.outcome === 'updated',
      rawResponseBody: syncResult,
      errorText: syncResult.outcome === 'failed' ? syncResult.failureReason : null,
    });

    if (syncResult.outcome === 'updated' || !hadContent) {
      const activeLibrary = await loadActiveLibrary();
      if (activeLibrary) {
        setLoadState({ status: 'ready', library: activeLibrary });
        if (hadContent) setHasFreshContentNotice(true);
      } else if (!hadContent) setLoadState(unavailableStateFor(syncResult));
    }
    return syncResult;
  }, [addDebugLogEntry]);

  // Waits for the settings (the Wi-Fi option), then shows what is on the phone and checks for news once.
  const hasStartedRef = useRef(false);
  useEffect(() => {
    if (!areSettingsLoaded || hasStartedRef.current) return;
    hasStartedRef.current = true;
    void (async () => {
      const [activeLibrary, lastKnownReleaseInfo] = await Promise.all([loadActiveLibrary(), loadLastKnownReleaseInfo()]);
      setReleaseInfo((currentReleaseInfo) => currentReleaseInfo ?? lastKnownReleaseInfo);
      if (activeLibrary) setLoadState({ status: 'ready', library: activeLibrary });
      await runSync(activeLibrary !== null);
    })();
  }, [areSettingsLoaded, runSync]);

  const appUpdateNotice = useMemo(
    () => decideAppUpdateNotice(installedAppVersion(), releaseInfo, appSettings.dismissedAppVersion || null),
    [releaseInfo, appSettings.dismissedAppVersion],
  );
  const dismissFreshContentNotice = useCallback(() => setHasFreshContentNotice(false), []);

  const resolveContentUri = useCallback(
    (relativePath: string): string | null => {
      if (loadState.status !== 'ready') return null;
      const storedFileName = loadState.library.storedFileNameForPath(relativePath);
      return storedFileName ? storedFileUri(storedFileName) : null;
    },
    [loadState],
  );

  const contextValue = useMemo<ContentContextValue>(
    () => ({
      loadState,
      lastSyncResult,
      checkForNewContent: (checkOptions?: CheckForNewContentOptions) => runSync(undefined, checkOptions),
      appUpdateNotice,
      hasFreshContentNotice,
      dismissFreshContentNotice,
      resolveContentUri,
    }),
    [loadState, lastSyncResult, runSync, appUpdateNotice, hasFreshContentNotice, dismissFreshContentNotice, resolveContentUri],
  );
  return <ContentContext.Provider value={contextValue}>{children}</ContentContext.Provider>;
}

/**
 * Keeps the content as it was when the screen opened: new lessons activated in the background
 * never change the steps of a lesson or a review that is in progress. Files of the old version stay
 * on the phone until the next sync starts, so its audio keeps playing.
 */
export function ContentSnapshotProvider({ children }: { children: ReactNode }) {
  const liveContent = useContent();
  const [snapshotLoadState] = useState(liveContent.loadState);
  const snapshotValue = useMemo<ContentContextValue>(() => {
    if (snapshotLoadState.status !== 'ready') return liveContent;
    const snapshotLibrary = snapshotLoadState.library;
    return {
      ...liveContent,
      loadState: snapshotLoadState,
      resolveContentUri: (relativePath: string) => {
        const storedFileName = snapshotLibrary.storedFileNameForPath(relativePath);
        return storedFileName ? storedFileUri(storedFileName) : null;
      },
    };
  }, [liveContent, snapshotLoadState]);
  return <ContentContext.Provider value={snapshotValue}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentContextValue {
  const contextValue = useContext(ContentContext);
  if (!contextValue) throw new Error('useContent must be used inside ContentProvider');
  return contextValue;
}

/** Only for screens rendered after the content gate in app/_layout.tsx. */
export function useContentLibrary(): ContentLibrary {
  const { loadState } = useContent();
  if (loadState.status !== 'ready') throw new Error('Content is not ready');
  return loadState.library;
}
