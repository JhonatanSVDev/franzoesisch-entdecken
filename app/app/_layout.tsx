import { Cinzel_600SemiBold, Cinzel_700Bold, useFonts } from '@expo-google-fonts/cinzel';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ContentGate } from '../src/content/ContentGate';
import { removeLegacyRecordings } from '../src/audio/recordingStorage';
import { ContentProvider } from '../src/content/ContentContext';
import { DebugLogProvider } from '../src/debug/debugLog';
import { DictionaryProvider } from '../src/dictionary/DictionaryProvider';
import { SavedWordsProvider } from '../src/dictionary/SavedWordsContext';
import { installGlobalErrorHandler } from '../src/errors/globalErrorHandler';
import { germanTexts } from '../src/i18n/de';
import { LessonProgressProvider } from '../src/lesson/LessonProgressContext';
import { MarkingsLegendProvider } from '../src/markings/MarkingsLegend';
import { AppConfigProvider } from '../src/practice/AppConfigContext';
import { NotificationPermissionAtStart } from '../src/reminder/NotificationPermissionAtStart';
import { ReminderSync } from '../src/reminder/ReminderSync';
import { SettingsProvider, useSettings } from '../src/settings/SettingsContext';
import { PracticeStreakProvider } from '../src/streak/PracticeStreakContext';
import { appFonts } from '../src/ui/theme';
import { WelcomeMessage } from '../src/welcome/WelcomeMessage';
import { ThemeProvider, useAppColors, useThemeName } from '../src/ui/ThemeContext';

installGlobalErrorHandler();

export default function RootLayout() {
  // Cinzel is bundled with the app (works offline). If it ever fails to load, the system font is used.
  const [areFontsLoaded, fontLoadError] = useFonts({ Cinzel_700Bold, Cinzel_600SemiBold });

  // Builds before Milestone 4 kept recordings in the documents folder (included in backups): remove them once.
  useEffect(() => {
    removeLegacyRecordings();
  }, []);

  if (!areFontsLoaded && !fontLoadError) return null;

  return (
    <SafeAreaProvider>
      <DebugLogProvider>
        <SettingsProvider>
          <ThemeProvider>
            <ReminderSync />
            <NotificationPermissionAtStart />
            <AppConfigProvider>
              <ContentProvider>
                <PracticeStreakProvider>
                  <LessonProgressProvider>
                    <MarkingsLegendProvider>
                      <SavedWordsProvider>
                        <DictionaryProvider>
                          <ThemedNavigation hasDisplayFont={!fontLoadError} />
                        </DictionaryProvider>
                      </SavedWordsProvider>
                    </MarkingsLegendProvider>
                  </LessonProgressProvider>
                </PracticeStreakProvider>
              </ContentProvider>
            </AppConfigProvider>
          </ThemeProvider>
        </SettingsProvider>
      </DebugLogProvider>
    </SafeAreaProvider>
  );
}

const HEADER_TITLE_FONT_SIZE = 20;
const MAXIMUM_HEADER_TITLE_SCALE = 1.1;

/** Waits for the stored settings, so a learner with «Dunkles Design» never sees a light flash. */
function ThemedNavigation({ hasDisplayFont }: { hasDisplayFont: boolean }) {
  // The header has one line only: the phone's large letters may enlarge the title a little, not cut it off.
  const headerTitleFontSize = HEADER_TITLE_FONT_SIZE / Math.max(1, useWindowDimensions().fontScale / MAXIMUM_HEADER_TITLE_SCALE);
  const appColors = useAppColors();
  const themeName = useThemeName();
  const { areSettingsLoaded } = useSettings();
  if (!areSettingsLoaded) return null;
  return (
    <>
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      <ContentGate>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: appColors.background },
            headerTintColor: appColors.text,
            headerTitleStyle: { fontSize: headerTitleFontSize, fontFamily: hasDisplayFont ? appFonts.displaySemiBold : undefined, color: appColors.titleText },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: appColors.background },
          }}
        >
          <Stack.Screen name="index" options={{ title: germanTexts.appTitle }} />
          <Stack.Screen name="lesson/[lessonId]" options={{ title: '' }} />
          <Stack.Screen name="challenge/[lessonId]" options={{ title: germanTexts.lesson.challengeTitle }} />
          <Stack.Screen name="review" options={{ title: germanTexts.review.title }} />
          <Stack.Screen name="vocabulary" options={{ title: germanTexts.library.vocabularyTitle }} />
          <Stack.Screen name="grammar" options={{ title: germanTexts.library.grammarTitle }} />
          <Stack.Screen name="episodes" options={{ title: germanTexts.home.allEpisodesTitle }} />
          <Stack.Screen name="settings" options={{ title: germanTexts.settings.title }} />
          <Stack.Screen name="ai-practice" options={{ title: germanTexts.aiPractice.title }} />
          <Stack.Screen name="episode/[episodeId]" options={{ title: germanTexts.episodeOverview.screenTitle }} />
          <Stack.Screen name="episode-closing/[episodeId]" options={{ title: germanTexts.episodeClosing.screenTitle }} />
          <Stack.Screen name="episode-challenge/[episodeId]" options={{ title: germanTexts.warmUpChallenge.screenTitle }} />
          <Stack.Screen name="placement" options={{ title: germanTexts.placement.screenTitle }} />
        </Stack>
        <WelcomeMessage />
      </ContentGate>
    </>
  );
}
