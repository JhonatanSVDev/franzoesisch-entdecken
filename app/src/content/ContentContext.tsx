/**
 * Loads the active content at start-up and checks the Worker for a newer version.
 * - Content on the phone: the app is usable at once; a newer version is downloaded in the
 *   background and shown after activation.
 * - Nothing on the phone yet (first start): a loading screen with progress; without internet,
 *   a friendly German message with "try again".
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isWorkerConfigured } from '../api/workerClient';
import { useDebugLog } from '../debug/debugLog';
import { setContentVersionForErrorLog } from '../persistence/errorLogRepository';
import { loadContentLibrary, type ContentLibrary } from './contentLibrary';
import { parseManifestText, synchronizeContent, type ContentSyncResult } from './contentSync';
import { computeSha256WithExpoCrypto, expoContentFileStore, storedFileUri, workerContentSource } from './expoContentStorage';

export type ContentLoadState =
  | { status: 'loading' }
  | { status: 'downloading'; downloadedCount: number; totalCount: number }
  | { status: 'ready'; library: ContentLibrary }
  | { status: 'unavailable'; reason: 'offline' | 'failed' | 'notConfigured' };

interface ContentContextValue {
  loadState: ContentLoadState;
  lastSyncResult: ContentSyncResult | null;
  /** Checks the Worker for new content; resolves with the result (for the settings screen). */
  checkForNewContent: () => Promise<ContentSyncResult>;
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

export function ContentProvider({ children }: { children: ReactNode }) {
  const [loadState, setLoadState] = useState<ContentLoadState>({ status: 'loading' });
  const [lastSyncResult, setLastSyncResult] = useState<ContentSyncResult | null>(null);
  const loadStateRef = useRef(loadState);
  useEffect(() => {
    loadStateRef.current = loadState;
    setContentVersionForErrorLog(loadState.status === 'ready' ? loadState.library.contentVersion : null);
  }, [loadState]);
  const { addDebugLogEntry } = useDebugLog();

  /** hasActiveContent: pass it when the state was set in the same tick (the ref is only updated on render). */
  const runSync = useCallback(async (hasActiveContent?: boolean): Promise<ContentSyncResult> => {
    const hadContent = hasActiveContent ?? loadStateRef.current.status === 'ready';
    const syncStartTime = Date.now();
    const syncResult = await synchronizeContent({
      fileStore: expoContentFileStore,
      contentSource: workerContentSource,
      computeSha256: computeSha256WithExpoCrypto,
      onProgress: (downloadedCount, totalCount) => {
        if (!hadContent && totalCount > 0) setLoadState({ status: 'downloading', downloadedCount, totalCount });
      },
    });
    setLastSyncResult(syncResult);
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
      if (activeLibrary) setLoadState({ status: 'ready', library: activeLibrary });
      else if (!hadContent) {
        setLoadState({
          status: 'unavailable',
          reason: !isWorkerConfigured() ? 'notConfigured' : syncResult.outcome === 'failed' ? 'failed' : 'offline',
        });
      }
    }
    return syncResult;
  }, [addDebugLogEntry]);

  useEffect(() => {
    let isStillMounted = true;
    void (async () => {
      const activeLibrary = await loadActiveLibrary();
      if (!isStillMounted) return;
      if (activeLibrary) setLoadState({ status: 'ready', library: activeLibrary });
      await runSync(activeLibrary !== null);
    })();
    return () => {
      isStillMounted = false;
    };
  }, [runSync]);

  const resolveContentUri = useCallback(
    (relativePath: string): string | null => {
      if (loadState.status !== 'ready') return null;
      const storedFileName = loadState.library.storedFileNameForPath(relativePath);
      return storedFileName ? storedFileUri(storedFileName) : null;
    },
    [loadState],
  );

  const contextValue = useMemo<ContentContextValue>(
    () => ({ loadState, lastSyncResult, checkForNewContent: () => runSync(), resolveContentUri }),
    [loadState, lastSyncResult, runSync, resolveContentUri],
  );
  return <ContentContext.Provider value={contextValue}>{children}</ContentContext.Provider>;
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
