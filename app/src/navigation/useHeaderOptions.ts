/** The look of the title bar, the same above the main screens (tabs) and above everything opened from them. */
import { isLoaded } from 'expo-font';
import { useWindowDimensions } from 'react-native';
import { appFonts } from '../ui/theme';
import { useAppColors } from '../ui/ThemeContext';

const HEADER_TITLE_FONT_SIZE = 20;
const MAXIMUM_HEADER_TITLE_SCALE = 1.1;

export function useHeaderOptions() {
  const appColors = useAppColors();
  // The header has one line only: the phone's large letters may enlarge the title a little, not cut it off.
  const headerTitleFontSize = HEADER_TITLE_FONT_SIZE / Math.max(1, useWindowDimensions().fontScale / MAXIMUM_HEADER_TITLE_SCALE);
  return {
    headerStyle: { backgroundColor: appColors.background },
    headerTintColor: appColors.text,
    headerTitleStyle: {
      fontSize: headerTitleFontSize,
      // If Cinzel ever fails to load, the system font is used.
      fontFamily: isLoaded(appFonts.displaySemiBold) ? appFonts.displaySemiBold : undefined,
      color: appColors.titleText,
    },
    headerShadowVisible: false,
  };
}
