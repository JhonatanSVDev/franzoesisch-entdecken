/**
 * The welcome message on the first start (a Christmas present): it cannot be closed during the first
 * seconds, so it is read and not tapped away, and it appears only once. It counts as seen only when
 * she taps «Los geht’s!»: if the app is closed during the wait, it comes again next time.
 */
import type { AppSettings } from '../persistence/settingsRepository';

export const WELCOME_MESSAGE_WAIT_SECONDS = 5;

export function shouldShowWelcomeMessage(appSettings: Pick<AppSettings, 'hasSeenWelcomeMessage'>): boolean {
  return !appSettings.hasSeenWelcomeMessage;
}

/** 5, 4, … 1, then 0 = the button can be tapped. */
export function secondsLeftBeforeClosing(elapsedMilliseconds: number, waitSeconds: number = WELCOME_MESSAGE_WAIT_SECONDS): number {
  return Math.max(0, Math.ceil(waitSeconds - Math.max(0, elapsedMilliseconds) / 1000));
}
