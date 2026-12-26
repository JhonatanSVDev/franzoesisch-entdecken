/**
 * Loads the active content at start-up and checks the Worker for a newer version.
 * - Content on the phone: the app is usable at once; a newer version is downloaded in the
 *   background and shown after activation.
 * - Nothing on the phone yet (first start): a loading screen with progress; without internet,
 *   a friendly German message with "try again".
 * - «Nur über WLAN herunterladen»: downloads wait for Wi-Fi; the learner can still load now.
 * - While files are downloaded, a notification keeps the download going in other apps (downloadKeepAlive);
 *   a download that broke off resumes when she comes back to the app.
 * - Every server answer carries the release info (new APK); content that needs a newer app is not
 *   activated (PRD 6.6), the lessons already on the phone keep working.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { ReleaseNote } from '@franzoesisch/content-schema';
import { isWorkerConfigured } from '../api/workerClient';
import { useDebugLog } from '../debug/debugLog';
import { recordAppError, setContentVersionForErrorLog } from '../persistence/errorLogRepository';
import { useSettings } from '../settings/SettingsContext';
import { decideAppUpdateNotice, releaseInfoOf, type AppUpdateNotice, type ReleaseInfo } from './appUpdate';
import { contentFileUriFor, loadContentLibrary, mergeDraftEpisodes, type ContentLibrary, type ContentLibraryOptions, type DraftContent } from './contentLibrary';
import { createSingleFlightRunner, parseManifestText, shouldResumeSyncOnReturn, synchronizeContent, type ContentSyncResult } from './contentSync';
import { ARE_DRAFT_EPISODES_INCLUDED, loadDraftContent } from './draftContent';
import { draftServerContentSource, expoDraftFileStore } from './expoDraftContentStorage';
import { installedAppVersion, isOnUnmeteredConnection } from './deviceState';
import { createExpoDownloadKeepAlive } from './expoDownloadKeepAlive';
import { fetchReleaseInfo } from './expoNewVersionCheck';
import { createReleaseInfoRefresher } from './releaseInfoRefresh';
import { releaseNotesUpTo } from './releaseNotes';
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
  /** What the installed version and the ones before it brought, newest first (empty until the server answered once). */
  installedReleaseNotes: ReleaseNote[];
  /** True after new lessons were activated in the background, until the learner closes the notice. */
  hasFreshContentNotice: boolean;
  dismissFreshContentNotice: () => void;
  /** file:// URI of a published path (audio/…, images/…), or null when it is not stored. */
  resolveContentUri: (relativePath: string) => string | null;
}

const ContentContext = createContext<ContentContextValue | null>(null);

/** PRD v7.1 7.2: draft episodes only in the development build. */
const CONTENT_LIBRARY_OPTIONS: ContentLibraryOptions = { includeDraftEpisodes: ARE_DRAFT_EPISODES_INCLUDED };

async function loadActiveLibrary(): Promise<ContentLibrary | null> {
  const activeManifest = parseManifestText(await expoContentFileStore.readActiveManifestText());
  if (!activeManifest) return null;
  try {
    return await loadContentLibrary(activeManifest, expoContentFileStore.readStoredFileText, CONTENT_LIBRARY_OPTIONS);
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
  const [draftContent, setDraftContent] = useState<DraftContent | null>(null);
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
  const lastSyncResultRef = useRef<ContentSyncResult | null>(null);
  const hasActivatedContentThisSessionRef = useRef(false);
  const releaseInfoRefresherRef = useRef(
    createReleaseInfoRefresher({ readStoredReleaseInfo, fetchReleaseInfo, storeReleaseInfo: writeStoredReleaseInfo, now: Date.now }),
  );

  /** Development build only: the draft episodes from `npm run content:serve-drafts` (or the last ones loaded). */
  const refreshDraftContent = useCallback(async () => {
    if (!ARE_DRAFT_EPISODES_INCLUDED) return;
    const draftStartTime = Date.now();
    const draftLoadResult = await loadDraftContent(draftServerContentSource, expoDraftFileStore, computeSha256WithExpoCrypto);
    addDebugLogEntry({
      cardName: 'Inhalte · Entwürfe (nur Entwicklung)',
      usedMode: 'online',
      latencyMilliseconds: Date.now() - draftStartTime,
      succeeded: draftLoadResult.outcome === 'loaded',
      rawResponseBody:
        draftLoadResult.outcome === 'loaded'
          ? { source: draftLoadResult.source, episodes: draftLoadResult.draftContent.episodes.map((loadedEpisode) => loadedEpisode.episode.id), downloaded: draftLoadResult.downloadedFileCount }
          : draftLoadResult,
      errorText: draftLoadResult.outcome === 'failed' ? draftLoadResult.failureReason : null,
    });
    if (draftLoadResult.outcome === 'loaded') setDraftContent(draftLoadResult.draftContent);
  }, [addDebugLogEntry]);

  /** hasActiveContent: pass it when the state was set in the same tick (the ref is only updated on render). */
  const runSyncNow = useCallback(async (hasActiveContent?: boolean, checkOptions: CheckForNewContentOptions = {}): Promise<ContentSyncResult> => {
    const hadContent = hasActiveContent ?? loadStateRef.current.status === 'ready';
    if (!hadContent) setLoadState({ status: 'loading' });
    const syncStartTime = Date.now();
    const downloadKeepAlive = createExpoDownloadKeepAlive();
    if (!hadContent) downloadKeepAlive.startBeforeChecking();
    const syncResult = await synchronizeContent({
      fileStore: expoContentFileStore,
      contentSource: workerContentSource,
      computeSha256: computeSha256WithExpoCrypto,
      appVersion: installedAppVersion(),
      isDownloadAllowed: async () => checkOptions.ignoreWifiOnly === true || !isWifiOnlyRef.current || (await isOnUnmeteredConnection()),
      onProgress: (storedCount, totalCount) => {
        downloadKeepAlive.reportProgress(storedCount, totalCount);
        if (!hadContent && totalCount > 0) setLoadState({ status: 'downloading', downloadedCount: storedCount, totalCount });
      },
    }).finally(() => downloadKeepAlive.finish());
    setLastSyncResult(syncResult);
    lastSyncResultRef.current = syncResult;
    if (syncResult.outcome === 'updated') hasActivatedContentThisSessionRef.current = true;
    if ('releaseInfo' in syncResult) {
      setReleaseInfo(syncResult.releaseInfo);
      releaseInfoRefresherRef.current.noteServerAnswer();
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

    await refreshDraftContent();
    if (syncResult.outcome === 'updated' || !hadContent) {
      const activeLibrary = await loadActiveLibrary();
      if (activeLibrary) {
        setLoadState({ status: 'ready', library: activeLibrary });
        if (hadContent) setHasFreshContentNotice(true);
      } else if (!hadContent) setLoadState(unavailableStateFor(syncResult));
    }
    return syncResult;
  }, [addDebugLogEntry, refreshDraftContent]);

  // The start sync and «Nach neuen Lektionen suchen» share one running sync (two at once delete each other's downloads).
  const singleSyncRunnerRef = useRef(createSingleFlightRunner<ContentSyncResult>());
  const runSync = useCallback(
    (hasActiveContent?: boolean, checkOptions?: CheckForNewContentOptions): Promise<ContentSyncResult> =>
      singleSyncRunnerRef.current(() => runSyncNow(hasActiveContent, checkOptions)),
    [runSyncNow],
  );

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

  // Back in the app after a download broke off in the background: go on where it stopped.
  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState !== 'active' || !shouldResumeSyncOnReturn(lastSyncResultRef.current, hasActivatedContentThisSessionRef.current)) return;
      void runSync();
    });
    return () => appStateSubscription.remove();
  }, [runSync]);

  // Back in an app that stayed open for hours or days: there may be a newer APK by now.
  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState !== 'active') return;
      releaseInfoRefresherRef.current.refreshOnReturn(setReleaseInfo).catch((refreshError: unknown) => recordAppError('appUpdate', refreshError));
    });
    return () => appStateSubscription.remove();
  }, []);

  const appUpdateNotice = useMemo(
    () => decideAppUpdateNotice(installedAppVersion(), releaseInfo, appSettings.dismissedAppVersion || null),
    [releaseInfo, appSettings.dismissedAppVersion],
  );
  const installedReleaseNotes = useMemo(() => releaseNotesUpTo(releaseInfo?.releaseNotes ?? [], installedAppVersion()), [releaseInfo]);
  const dismissFreshContentNotice = useCallback(() => setHasFreshContentNotice(false), []);

  // The published library plus the draft episodes (development build only).
  const loadStateWithDrafts = useMemo<ContentLoadState>(
    () => (loadState.status === 'ready' ? { status: 'ready', library: mergeDraftEpisodes(loadState.library, draftContent, CONTENT_LIBRARY_OPTIONS) } : loadState),
    [loadState, draftContent],
  );

  const resolveContentUri = useCallback(
    (relativePath: string): string | null =>
      loadStateWithDrafts.status === 'ready' ? contentFileUriFor(loadStateWithDrafts.library, relativePath, storedFileUri) : null,
    [loadStateWithDrafts],
  );

  const contextValue = useMemo<ContentContextValue>(
    () => ({
      loadState: loadStateWithDrafts,
      lastSyncResult,
      checkForNewContent: (checkOptions?: CheckForNewContentOptions) => runSync(undefined, checkOptions),
      appUpdateNotice,
      installedReleaseNotes,
      hasFreshContentNotice,
      dismissFreshContentNotice,
      resolveContentUri,
    }),
    [loadStateWithDrafts, lastSyncResult, runSync, appUpdateNotice, installedReleaseNotes, hasFreshContentNotice, dismissFreshContentNotice, resolveContentUri],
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
      resolveContentUri: (relativePath: string) => contentFileUriFor(snapshotLibrary, relativePath, storedFileUri),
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
