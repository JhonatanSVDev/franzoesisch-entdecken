/**
 * What the content sync needs to know about the phone: the installed app version and whether the
 * current connection counts as Wi-Fi (for «Nur über WLAN herunterladen»).
 */
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';

/** "1.0.0" — from the installed APK, or from app.json in development. */
export function installedAppVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';
}

/** Wi-Fi or a cable count; mobile data and unknown connections do not. */
export async function isOnUnmeteredConnection(): Promise<boolean> {
  try {
    const networkState = await getNetworkStateAsync();
    return networkState.type === NetworkStateType.WIFI || networkState.type === NetworkStateType.ETHERNET;
  } catch {
    return false;
  }
}
