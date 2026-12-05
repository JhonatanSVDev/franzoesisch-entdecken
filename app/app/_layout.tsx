import { Cinzel_600SemiBold, Cinzel_700Bold, useFonts } from '@expo-google-fonts/cinzel';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ContentGate } from '../src/content/ContentGate';
import { removeLegacyRecordings } from '../src/audio/recordingStorage';
import { ContentProvider } from '../src/content/ContentContext';
import { DebugLogProvider } from '../src/debug/debugLog';
import { installGlobalErrorHandler } from '../src/errors/globalErrorHandler';
import { germanTexts } from '../src/i18n/de';
import { LessonProgressProvider } from '../src/lesson/LessonProgressContext';
import { AppConfigProvider } from '../src/practice/AppConfigContext';
import { ReminderSync } from '../src/reminder/ReminderSync';
import { SettingsProvider } from '../src/settings/SettingsContext';
import { appColors, appFonts } from '../src/ui/theme';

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
      <StatusBar style="light" />
      <DebugLogProvider>
        <SettingsProvider>
          <ReminderSync />
          <AppConfigProvider>
            <ContentProvider>
              <LessonProgressProvider>
                <ContentGate>
                  <Stack
                    screenOptions={{
                      headerStyle: { backgroundColor: appColors.background },
                      headerTintColor: appColors.text,
                      headerTitleStyle: { fontFamily: fontLoadError ? undefined : appFonts.displaySemiBold, color: appColors.titleText },
                      headerShadowVisible: false,
                      headerBackButtonDisplayMode: 'minimal',
                      contentStyle: { backgroundColor: appColors.background },
                    }}
                  >
                    <Stack.Screen name="index" options={{ title: germanTexts.appTitle }} />
                    <Stack.Screen name="lesson/[lessonId]" options={{ title: '' }} />
                    <Stack.Screen name="challenge/[lessonId]" options={{ title: germanTexts.lesson.challengeTitle }} />
                    <Stack.Screen name="review" options={{ title: germanTexts.review.title }} />
                    <Stack.Screen name="settings" options={{ title: germanTexts.settings.title }} />
                    <Stack.Screen name="ai-practice" options={{ title: germanTexts.aiPractice.title }} />
                    <Stack.Screen name="episode/[episodeId]" options={{ title: germanTexts.episodeClosing.screenTitle }} />
                  </Stack>
                </ContentGate>
              </LessonProgressProvider>
            </ContentProvider>
          </AppConfigProvider>
        </SettingsProvider>
      </DebugLogProvider>
    </SafeAreaProvider>
  );
}
