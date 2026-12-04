import { Platform } from 'react-native';

/** "Google Pixel 7 · Android 15 (API 35)" — no identifiers, only what helps to reproduce a problem. */
export function describeDevice(): string {
  const platformConstants = Platform.constants as Partial<Record<'Brand' | 'Model' | 'Manufacturer' | 'Release', string>>;
  const deviceName = [platformConstants.Manufacturer ?? platformConstants.Brand, platformConstants.Model].filter(Boolean).join(' ') || 'unbekannt';
  return `${deviceName} · ${Platform.OS} ${platformConstants.Release ?? ''} (API ${String(Platform.Version)})`.replace(/\s+/g, ' ');
}
