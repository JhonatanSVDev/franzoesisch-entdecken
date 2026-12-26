import { Pressable, useWindowDimensions, View } from 'react-native';
import { useFontScale } from '../settings/SettingsContext';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

/** Below this width, measured in letters (width ÷ text scale), «Einstellungen» needs the place of the arrow. */
const MINIMUM_WIDTH_FOR_ARROW = 290;

interface ActionTileProps {
  tileLabel: string;
  /** One short line: what is behind it. */
  detailText: string;
  iconName: AppIconName;
  onPress: () => void;
}

/** One entry of the menu «Mehr»: a full-width row, so a long word never breaks in the middle. */
export function ActionTile({ tileLabel, detailText, iconName, onPress }: ActionTileProps) {
  const tileStyles = useTileStyles();
  const appColors = useAppColors();
  const { width: windowWidth, fontScale: systemFontScale } = useWindowDimensions();
  const isNarrow = windowWidth / (useFontScale() * systemFontScale) < MINIMUM_WIDTH_FOR_ARROW;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tileLabel}. ${detailText}`}
      onPress={onPress}
      style={({ pressed }) => [tileStyles.tile, isNarrow && tileStyles.narrowTile, pressed && tileStyles.pressed]}
    >
      <View style={tileStyles.iconBadge}>
        <AppIcon iconName={iconName} iconSize={28} iconColor={appColors.primary} />
      </View>
      <View style={tileStyles.tileTexts}>
        <Text style={tileStyles.label}>{tileLabel}</Text>
        <Text style={tileStyles.detail}>{detailText}</Text>
      </View>
      {isNarrow ? null : <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />}
    </Pressable>
  );
}

const useTileStyles = createThemedStyles((appColors) => ({
  tile: {
    flexDirection: 'row',
    minHeight: MINIMUM_TOUCH_SIZE + 24,
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: appColors.heroBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  narrowTile: { gap: 10, paddingHorizontal: 10 },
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
  tileTexts: { flex: 1, gap: 2 },
  label: { fontSize: 20, fontWeight: '700', color: appColors.text },
  detail: { fontSize: 16, color: appColors.mutedText },
}));
