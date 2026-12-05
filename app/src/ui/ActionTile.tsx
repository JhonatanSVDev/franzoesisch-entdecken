import { Pressable } from 'react-native';
import { spokenLabel } from './accessibilityText';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

/** Square-ish tile with a big icon over its label (home: Wiederholen, Mit KI üben, Einstellungen). */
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
      <AppIcon iconName={iconName} iconSize={30} iconColor={appColors.primary} />
      <Text style={tileStyles.label}>{tileLabel}</Text>
    </Pressable>
  );
}

const useTileStyles = createThemedStyles((appColors) => ({
  tile: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: MINIMUM_TOUCH_SIZE * 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: appColors.heroBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  label: { fontSize: 18, fontWeight: '700', color: appColors.text, textAlign: 'center' },
}));
