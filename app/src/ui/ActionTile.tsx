import { Pressable, View } from 'react-native';
import { spokenLabel } from './accessibilityText';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

/**
 * Big full-width home button: icon in a round badge, label next to it. One per row, so a long word
 * («Einstellungen») never breaks in the middle, even at «Sehr groß» (seen on the phone, Hito C).
 */
export function ActionTile({ tileLabel, iconName, onPress }: { tileLabel: string; iconName: AppIconName; onPress: () => void }) {
  const tileStyles = useTileStyles();
  const appColors = useAppColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(tileLabel)}
      onPress={onPress}
      style={({ pressed }) => [tileStyles.tile, pressed && tileStyles.pressed]}
    >
      <View style={tileStyles.iconBadge}>
        <AppIcon iconName={iconName} iconSize={28} iconColor={appColors.primary} />
      </View>
      <Text style={tileStyles.label}>{tileLabel}</Text>
      <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />
    </Pressable>
  );
}

const useTileStyles = createThemedStyles((appColors) => ({
  tile: {
    flexDirection: 'row',
    minHeight: MINIMUM_TOUCH_SIZE + 24,
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: appColors.heroBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: appColors.cardBackground,
    borderWidth: 1.5,
    borderColor: appColors.primary,
  },
  label: { flex: 1, fontSize: 20, fontWeight: '700', color: appColors.text },
}));
