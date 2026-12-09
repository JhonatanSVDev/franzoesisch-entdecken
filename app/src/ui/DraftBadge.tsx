import { View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { AppIcon } from './AppIcon';
import { Text } from './AppText';
import { createThemedStyles, useAppColors } from './ThemeContext';

/**
 * PRD v7.1 7.2: «Entwurf» on draft episodes (development build only) — the script has not been
 * reviewed by a native speaker yet. Deliberately loud: it must never be mistaken for real content.
 */
export function DraftBadge() {
  const badgeStyles = useBadgeStyles();
  const appColors = useAppColors();
  return (
    <View style={badgeStyles.draftBadge} accessibilityLabel={germanTexts.drafts.badgeAccessibility}>
      <AppIcon iconName="construct-outline" iconSize={18} iconColor={appColors.onAccentText} />
      <Text style={badgeStyles.draftBadgeText}>{germanTexts.drafts.badge}</Text>
    </View>
  );
}

const useBadgeStyles = createThemedStyles((appColors) => ({
  draftBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: appColors.accentEnd,
  },
  draftBadgeText: { fontSize: 16, fontWeight: '800', color: appColors.onAccentText, letterSpacing: 0.5 },
}));
