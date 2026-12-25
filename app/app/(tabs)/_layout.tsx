/** The four main screens with the bar at the bottom. Android's Back goes to «Lernen» first, then closes the app. */
import { Tabs } from 'expo-router/js-tabs';
import { germanTexts } from '../../src/i18n/de';
import { AppTabBar } from '../../src/navigation/AppTabBar';
import { useHeaderOptions } from '../../src/navigation/useHeaderOptions';
import { useTodayReview } from '../../src/review/useTodayReview';
import { useAppColors } from '../../src/ui/ThemeContext';

export default function MainTabsLayout() {
  const headerOptions = useHeaderOptions();
  const appColors = useAppColors();
  const dueReviewCount = useTodayReview()?.cardCount ?? 0;
  return (
    <Tabs
      backBehavior="firstRoute"
      tabBar={(tabBarProps) => <AppTabBar {...tabBarProps} dueReviewCount={dueReviewCount} />}
      screenOptions={{ ...headerOptions, headerTitleAlign: 'left', sceneStyle: { backgroundColor: appColors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: germanTexts.appTitle }} />
      <Tabs.Screen name="review" options={{ title: germanTexts.review.title }} />
      <Tabs.Screen name="vocabulary" options={{ title: germanTexts.library.vocabularyTitle }} />
      <Tabs.Screen name="more" options={{ title: germanTexts.tabs.more }} />
    </Tabs>
  );
}
