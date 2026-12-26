/**
 * New-APK notice for an app that is never closed: Android can keep it in memory for days, so asking the
 * server only at the start is not enough. When she comes back to the app, the release info is read again
 * if the last answer is a few hours old. Only the version numbers: the lessons are not switched here,
 * because a lesson that is open may still play files of the current content.
 */
import type { ReleaseInfo } from './appUpdate';

export const RELEASE_INFO_MAXIMUM_AGE_MILLISECONDS = 3 * 60 * 60 * 1000;

export interface ReleaseInfoRefreshDependencies {
  /** Also written by the daily background check. */
  readStoredReleaseInfo: () => Promise<ReleaseInfo | null>;
  /** null: offline, or the server has no manifest. */
  fetchReleaseInfo: () => Promise<ReleaseInfo | null>;
  storeReleaseInfo: (releaseInfo: ReleaseInfo) => Promise<void>;
  now: () => number;
}

export interface ReleaseInfoRefresher {
  /** The server just answered (content sync at the start, «Nach neuen Lektionen suchen»). */
  noteServerAnswer: () => void;
  refreshOnReturn: (showReleaseInfo: (releaseInfo: ReleaseInfo) => void) => Promise<void>;
}

export function createReleaseInfoRefresher(dependencies: ReleaseInfoRefreshDependencies): ReleaseInfoRefresher {
  let lastServerAnswerAt: number | null = null;
  let isFetching = false;

  function isServerCheckDue(): boolean {
    if (isFetching) return false;
    if (lastServerAnswerAt === null) return true;
    const age = dependencies.now() - lastServerAnswerAt;
    return age < 0 || age >= RELEASE_INFO_MAXIMUM_AGE_MILLISECONDS; // negative: the phone's clock was set back
  }

  return {
    noteServerAnswer: () => {
      lastServerAnswerAt = dependencies.now();
    },
    async refreshOnReturn(showReleaseInfo) {
      const storedReleaseInfo = await dependencies.readStoredReleaseInfo();
      if (storedReleaseInfo) showReleaseInfo(storedReleaseInfo);
      if (!isServerCheckDue()) return;
      isFetching = true;
      try {
        const releaseInfo = await dependencies.fetchReleaseInfo();
        if (!releaseInfo) return; // offline: asked again the next time she comes back
        lastServerAnswerAt = dependencies.now();
        showReleaseInfo(releaseInfo);
        await dependencies.storeReleaseInfo(releaseInfo);
      } finally {
        isFetching = false;
      }
    },
  };
}
