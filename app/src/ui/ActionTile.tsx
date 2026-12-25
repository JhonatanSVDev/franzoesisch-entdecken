import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useFontScale } from '../settings/SettingsContext';
import { spokenLabel } from './accessibilityText';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

/** Above this size a long word («Einstellungen») would break in half of the screen. */
const MAXIMUM_FONT_SCALE_FOR_TWO_COLUMNS = 1.15;
/** Below this width, measured in letters (width ÷ text scale), «Einstellungen» needs the place of the chevron. */
const MINIMUM_WIDTH_FOR_CHEVRON = 290;

function useHasTwoColumns(): boolean {
  return useFontScale() * useWindowDimensions().fontScale <= MAXIMUM_FONT_SCALE_FOR_TWO_COLUMNS;
}

/** The menu of the home screen: two tiles per row, one per row with large text. */
export function TileGrid({ children }: { children: ReactNode }) {
  const tileStyles = useTileStyles();
  return <View style={useHasTwoColumns() ? tileStyles.twoColumnGrid : tileStyles.oneColumnGrid}>{children}</View>;
}

/**
 * Home button with its icon in a round badge. With large text the label stands next to the icon in a
 * full-width row, so a long word never breaks in the middle (seen on the phone, Hito C).
 */
export function ActionTile({ tileLabel, iconName, onPress }: { tileLabel: string; iconName: AppIconName; onPress: () => void }) {
  const tileStyles = useTileStyles();
  const appColors = useAppColors();
  const hasTwoColumns = useHasTwoColumns();
  // Large text on a small phone: every point of the row belongs to the word.
  const isNarrow = useWindowDimensions().width / (useFontScale() * useWindowDimensions().fontScale) < MINIMUM_WIDTH_FOR_CHEVRON;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(tileLabel)}
      onPress={onPress}
      style={({ pressed }) => [tileStyles.tile, hasTwoColumns && tileStyles.halfTile, isNarrow && tileStyles.narrowTile, pressed && tileStyles.pressed]}
    >
      <View style={tileStyles.iconBadge}>
        <AppIcon iconName={iconName} iconSize={28} iconColor={appColors.primary} />
      </View>
      <Text style={[tileStyles.label, hasTwoColumns && tileStyles.halfTileLabel]}>{tileLabel}</Text>
      {hasTwoColumns || isNarrow ? null : <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />}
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
  oneColumnGrid: { gap: 12 },
  twoColumnGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // Just under half of the row: with the gap, exactly two fit.
  halfTile: { flexDirection: 'column', flexGrow: 1, flexBasis: '45%', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  halfTileLabel: { flex: 0, fontSize: 17, textAlign: 'center' },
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
  label: { flex: 1, fontSize: 20, fontWeight: '700', color: appColors.text },
}));
