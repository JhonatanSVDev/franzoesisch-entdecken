/**
 * The bar at the bottom of the four main screens: Lernen, Wiederholen, Wörter, Mehr. Always icon and
 * word. A tab is as wide as its word needs, so the words can be larger than in four equal columns.
 * Lessons and review sessions open above it, without the bar.
 */
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, useWindowDimensions, View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { useFontScale } from '../settings/SettingsContext';
import { AppIcon, type AppIconName } from '../ui/AppIcon';
import { Text } from '../ui/AppText';
import { MINIMUM_TOUCH_SIZE } from '../ui/theme';
import { createThemedStyles, useAppColors } from '../ui/ThemeContext';
import { TAB_HORIZONTAL_PADDING, tabBarLabelSize } from './tabBarLabelSize';

const text = germanTexts.tabs;

export type MainTabName = 'index' | 'review' | 'vocabulary' | 'more';

const TAB_LABEL: Record<MainTabName, string> = { index: text.learn, review: text.review, vocabulary: text.words, more: text.more };
const TAB_ICON: Record<MainTabName, { chosen: AppIconName; notChosen: AppIconName }> = {
  index: { chosen: 'compass', notChosen: 'compass-outline' },
  review: { chosen: 'repeat', notChosen: 'repeat' },
  vocabulary: { chosen: 'book', notChosen: 'book-outline' },
  more: { chosen: 'menu', notChosen: 'menu' },
};

/** The keyboard (search in «Wörter») needs the space more than the bar does. */
function useIsKeyboardShown(): boolean {
  const [isKeyboardShown, setIsKeyboardShown] = useState(false);
  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardShown(true));
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardShown(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);
  return isKeyboardShown;
}

export function AppTabBar({ state, navigateToTab, insets, dueReviewCount }: BottomTabBarProps & { dueReviewCount: number }) {
  const tabBarStyles = useTabBarStyles();
  const appColors = useAppColors();
  const { width: windowWidth, fontScale: systemFontScale } = useWindowDimensions();
  const labelSize = tabBarLabelSize(Object.values(TAB_LABEL), windowWidth - insets.left - insets.right, useFontScale() * systemFontScale);
  const isKeyboardShown = useIsKeyboardShown();
  if (isKeyboardShown) return null;
  return (
    <View accessibilityRole="tablist" style={[tabBarStyles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {state.routes.map((tabRoute, tabIndex) => {
        const tabName = tabRoute.name as MainTabName;
        const isChosen = tabIndex === state.index;
        const tabColor = isChosen ? appColors.primary : appColors.mutedText;
        const showsDueCount = tabName === 'review' && dueReviewCount > 0;
        return (
          <Pressable
            key={tabRoute.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isChosen }}
            accessibilityLabel={showsDueCount ? text.reviewAccessibility(dueReviewCount) : TAB_LABEL[tabName]}
            onPress={() => navigateToTab(tabRoute.key)}
            style={({ pressed }) => [tabBarStyles.tab, pressed && tabBarStyles.pressed]}
          >
            <View style={[tabBarStyles.iconArea, isChosen && tabBarStyles.chosenIconArea]}>
              <AppIcon iconName={isChosen ? TAB_ICON[tabName].chosen : TAB_ICON[tabName].notChosen} iconSize={24} iconColor={tabColor} />
              {showsDueCount ? (
                <Text allowFontScaling={false} style={[tabBarStyles.dueCount, { fontSize: labelSize }]}>
                  {dueReviewCount}
                </Text>
              ) : null}
            </View>
            {/* tabBarLabelSize already contains both text scales: without scaling here, they do not count twice. */}
            <Text allowFontScaling={false} numberOfLines={1} style={[tabBarStyles.label, { fontSize: labelSize, color: tabColor }]}>
              {TAB_LABEL[tabName]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useTabBarStyles = createThemedStyles((appColors) => ({
  bar: { flexDirection: 'row', backgroundColor: appColors.cardBackground, borderTopWidth: 1, borderTopColor: appColors.border },
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: MINIMUM_TOUCH_SIZE,
    minHeight: MINIMUM_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: TAB_HORIZONTAL_PADDING,
  },
  pressed: { opacity: 0.7 },
  iconArea: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30, paddingHorizontal: 7, borderRadius: 15 },
  // The chosen tab is recognisable without colour: filled shape behind the icon.
  chosenIconArea: { backgroundColor: appColors.heroBackground },
  dueCount: { fontWeight: '700', color: appColors.text },
  label: { fontWeight: '700' },
}));
