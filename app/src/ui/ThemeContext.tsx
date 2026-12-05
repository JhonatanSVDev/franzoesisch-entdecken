/**
 * The active palette: light by default, dark when «Dunkles Design» is on (PRD 9).
 * - useAppColors() for colours used inline (icons, SVG, dynamic styles);
 * - createThemedStyles(factory) instead of StyleSheet.create for styles with colours: it returns a
 *   hook that builds the styles once per palette and shares them between all components.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useSettings } from '../settings/SettingsContext';
import { PALETTES, type AppColors, type ThemeName } from './theme';

const ThemeContext = createContext<ThemeName>('light');

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { appSettings } = useSettings();
  return <ThemeContext.Provider value={appSettings.isDarkThemeEnabled ? 'dark' : 'light'}>{children}</ThemeContext.Provider>;
}

export function useThemeName(): ThemeName {
  return useContext(ThemeContext);
}

export function useAppColors(): AppColors {
  return PALETTES[useContext(ThemeContext)];
}

/** Same typing as StyleSheet.create (keeps literal style values such as flexDirection: 'row'). */
type StyleSheetInput = Parameters<typeof StyleSheet.create>[0];

export function createThemedStyles<Styles extends StyleSheetInput>(buildStyles: (appColors: AppColors) => Styles & StyleSheetInput): () => Readonly<Styles> {
  const stylesByTheme = new Map<ThemeName, Readonly<Styles>>();
  return function useThemedStyles(): Readonly<Styles> {
    const themeName = useContext(ThemeContext);
    const cachedStyles = stylesByTheme.get(themeName);
    if (cachedStyles) return cachedStyles;
    const themedStyles = StyleSheet.create(buildStyles(PALETTES[themeName]));
    stylesByTheme.set(themeName, themedStyles);
    return themedStyles;
  };
}
