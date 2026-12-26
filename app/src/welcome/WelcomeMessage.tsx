/**
 * The welcome message (a Christmas present) on the first start. Full screen over the home screen; the
 * button and the Android back button only close it after WELCOME_MESSAGE_WAIT_SECONDS, and it is
 * remembered as seen only when she taps «Los geht’s!».
 */
import { useEffect, useState } from 'react';
import { AppState, Modal, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { installedAppVersion } from '../content/deviceState';
import { germanTexts } from '../i18n/de';
import { useSettings } from '../settings/SettingsContext';
import { ActionButton } from '../ui/ActionButton';
import { Text } from '../ui/AppText';
import { BodyText, HeroCard, Screen } from '../ui/Screen';
import { appFonts } from '../ui/theme';
import { createThemedStyles } from '../ui/ThemeContext';
import { countdownStartAfterAppStateChange, secondsLeftBeforeClosing, shouldShowWelcomeMessage } from './welcomeMessageRules';

const text = germanTexts.welcome;

export function WelcomeMessage() {
  const { appSettings, updateSetting } = useSettings();
  const isVisible = shouldShowWelcomeMessage(appSettings);

  function closeWelcomeMessage() {
    updateSetting('hasSeenWelcomeMessage', true);
    // A new learner gets no «what is new»: for her everything is new.
    updateSetting('lastExplainedAppVersion', installedAppVersion());
  }

  return (
    <Modal visible={isVisible} animationType="fade" onRequestClose={() => undefined}>
      {isVisible ? <WelcomePanel onClose={closeWelcomeMessage} /> : null}
    </Modal>
  );
}

function WelcomePanel({ onClose }: { onClose: () => void }) {
  const welcomeStyles = useWelcomeStyles();
  const [secondsLeft, setSecondsLeft] = useState(() => secondsLeftBeforeClosing(0));

  useEffect(() => {
    let countdownStart = countdownStartAfterAppStateChange(AppState.currentState, Date.now());
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      countdownStart = countdownStartAfterAppStateChange(nextAppState, Date.now());
      setSecondsLeft(secondsLeftBeforeClosing(0));
    });
    const countdownTimer = setInterval(() => {
      if (countdownStart === null) return;
      const nextSecondsLeft = secondsLeftBeforeClosing(Date.now() - countdownStart);
      setSecondsLeft(nextSecondsLeft);
      if (nextSecondsLeft === 0) {
        clearInterval(countdownTimer);
        appStateSubscription.remove();
      }
    }, 250);
    return () => {
      clearInterval(countdownTimer);
      appStateSubscription.remove();
    };
  }, []);

  const canClose = secondsLeft === 0;
  // Screen leaves the top to the navigation header; the modal has none, so it keeps the status bar free here.
  return (
    <SafeAreaView style={welcomeStyles.topSafeArea} edges={['top']}>
      <Screen
        footer={
          <ActionButton
            buttonLabel={canClose ? text.startButton : text.waitButton(secondsLeft)}
            buttonSize="big"
            iconName={canClose ? 'checkmark' : undefined}
            isDisabled={!canClose}
            onPress={onClose}
          />
        }
      >
        <HeroCard>
          <Text style={welcomeStyles.title} accessibilityRole="header">
            {text.title}
          </Text>
          <View style={welcomeStyles.paragraphs}>
            {text.paragraphs.map((paragraph) => (
              <BodyText key={paragraph}>{paragraph}</BodyText>
            ))}
          </View>
          <Text style={welcomeStyles.frenchWish}>{text.frenchWish}</Text>
        </HeroCard>
      </Screen>
    </SafeAreaView>
  );
}

const useWelcomeStyles = createThemedStyles((appColors) => ({
  topSafeArea: { flex: 1, backgroundColor: appColors.background },
  title: {
    fontFamily: appFonts.display,
    fontSize: 28,
    color: appColors.titleText,
    textAlign: 'center',
    marginBottom: 16,
  },
  paragraphs: { gap: 14 },
  frenchWish: {
    fontSize: 22,
    fontStyle: 'italic',
    fontWeight: '700',
    color: appColors.primary,
    textAlign: 'center',
    marginTop: 20,
  },
}));
