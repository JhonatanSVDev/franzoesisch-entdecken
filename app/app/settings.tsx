import * as Application from 'expo-application';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useContent } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { useSettings } from '../src/settings/SettingsContext';
import { ActionButton } from '../src/ui/ActionButton';
import { BodyText, Card, Screen } from '../src/ui/Screen';
import { appColors, MINIMUM_TOUCH_SIZE } from '../src/ui/theme';

const text = germanTexts.settings;
const TAPS_TO_TOGGLE_DEBUG_MODE = 7;
const TAP_SERIES_TIMEOUT_MILLISECONDS = 3000;

export default function SettingsScreen() {
  const { appSettings, updateSetting } = useSettings();
  const { loadState, checkForNewContent } = useContent();
  const { resetAllProgress } = useLessonProgress();
  const [contentMessage, setContentMessage] = useState<string | null>(null);
  const [isCheckingContent, setIsCheckingContent] = useState(false);
  const [versionTapCount, setVersionTapCount] = useState(0);
  const lastVersionTapRef = useRef(0);

  const appVersion = `${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})`;
  const contentVersion = loadState.status === 'ready' ? loadState.library.contentVersion : '—';

  /** Hidden debug mode: tap the version 7 times within a few seconds. */
  function handleVersionTap() {
    const now = Date.now();
    const tapCount = now - lastVersionTapRef.current > TAP_SERIES_TIMEOUT_MILLISECONDS ? 1 : versionTapCount + 1;
    lastVersionTapRef.current = now;
    if (tapCount >= TAPS_TO_TOGGLE_DEBUG_MODE) {
      updateSetting('isDebugModeEnabled', !appSettings.isDebugModeEnabled);
      setVersionTapCount(0);
      return;
    }
    setVersionTapCount(tapCount);
  }

  async function handleCheckForContent() {
    setIsCheckingContent(true);
    const syncResult = await checkForNewContent();
    setIsCheckingContent(false);
    setContentMessage(
      syncResult.outcome === 'updated' ? text.contentUpdated : syncResult.outcome === 'upToDate' ? text.contentUpToDate : germanTexts.content.downloadFailed,
    );
  }

  function confirmResetProgress() {
    Alert.alert(text.resetProgressConfirmTitle, text.resetProgressConfirmMessage, [
      { text: text.cancel, style: 'cancel' },
      { text: text.confirm, style: 'destructive', onPress: () => void resetAllProgress() },
    ]);
  }

  return (
    <Screen>
      <Card>
        <View style={settingsStyles.row}>
          <Text style={settingsStyles.label}>{text.showTranslationByDefault}</Text>
          <ActionButton
            buttonLabel={appSettings.showTranslationByDefault ? text.on : text.off}
            onPress={() => updateSetting('showTranslationByDefault', !appSettings.showTranslationByDefault)}
          />
        </View>
      </Card>
      <Card>
        <ActionButton buttonLabel={text.checkForContent} isBusy={isCheckingContent} onPress={() => void handleCheckForContent()} />
        {contentMessage ? <BodyText isMuted>{contentMessage}</BodyText> : null}
        <Text style={settingsStyles.label}>{`${text.contentVersionLabel}: ${contentVersion}`}</Text>
        <Pressable accessibilityRole="text" onPress={handleVersionTap} style={settingsStyles.versionRow}>
          <Text style={settingsStyles.label}>{`${text.appVersionLabel}: ${appVersion}`}</Text>
        </Pressable>
        {versionTapCount >= 3 ? <BodyText isMuted>{text.debugTapsRemaining(TAPS_TO_TOGGLE_DEBUG_MODE - versionTapCount)}</BodyText> : null}
        {appSettings.isDebugModeEnabled ? <BodyText isMuted>{text.debugEnabled}</BodyText> : null}
      </Card>
      {appSettings.isDebugModeEnabled ? (
        <>
          <ActionButton buttonLabel={text.resetProgress} onPress={confirmResetProgress} />
          <DebugPanel />
        </>
      ) : null}
    </Screen>
  );
}

const settingsStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 17, color: appColors.text, flexShrink: 1 },
  versionRow: { minHeight: MINIMUM_TOUCH_SIZE, justifyContent: 'center' },
});
