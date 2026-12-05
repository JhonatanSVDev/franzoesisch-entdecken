/**
 * Icons on buttons and titles (Ionicons from @expo/vector-icons, bundled with the app, so they also
 * work offline). Purely decorative: the meaning is always in the text next to them, so TalkBack skips them.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useFontScale } from '../settings/SettingsContext';

export type AppIconName = ComponentProps<typeof Ionicons>['name'];

export function AppIcon({ iconName, iconSize = 22, iconColor }: { iconName: AppIconName; iconSize?: number; iconColor: string }) {
  const fontScale = useFontScale();
  return (
    <Ionicons
      name={iconName}
      size={Math.round(iconSize * fontScale)}
      color={iconColor}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
