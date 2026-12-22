import { requireOptionalNativeModule } from 'expo';
import { germanTexts } from '../i18n/de';
import { createDownloadKeepAlive, type DownloadKeepAlive, type DownloadKeepAliveNativeModule } from './downloadKeepAlive';

/** null in Expo Go and on platforms without the local module (modules/download-keep-alive). */
const nativeKeepAliveModule = requireOptionalNativeModule<DownloadKeepAliveNativeModule>('DownloadKeepAlive');

export function createExpoDownloadKeepAlive(): DownloadKeepAlive {
  return createDownloadKeepAlive(nativeKeepAliveModule, {
    title: germanTexts.content.downloadNotificationTitle,
    preparingText: germanTexts.content.downloadNotificationPreparing,
    progressText: germanTexts.content.downloadNotificationText,
  });
}
