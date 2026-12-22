import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { germanTexts } from '../i18n/de';
import { ActionButton } from '../ui/ActionButton';
import { Text } from '../ui/AppText';
import { AppIcon } from '../ui/AppIcon';
import { appFonts } from '../ui/theme';
import { formatMegabytes } from './appUpdate';
import { AppUpdateNoticeCard } from './AppUpdateNoticeCard';
import { useContent, type ContentLoadState } from './ContentContext';
import { createThemedStyles, useAppColors } from '../ui/ThemeContext';

const text = germanTexts.content;

function unavailableMessage(loadState: Extract<ContentLoadState, { status: 'unavailable' }>): string {
  switch (loadState.reason) {
    case 'notConfigured':
      return text.notConfigured;
    case 'offline':
      return text.firstDownloadNeedsInternet;
    case 'waitingForWifi':
      return text.waitingForWifi(formatMegabytes(loadState.pendingBytes));
    case 'appUpdateRequired':
      return text.appTooOldForContent;
    default:
      return text.downloadFailed;
  }
}

/** Nothing else is shown until lesson content is on the phone (first start). */
export function ContentGate({ children }: { children: ReactNode }) {
  const gateStyles = useGateStyles();
  const appColors = useAppColors();
  const { loadState, checkForNewContent, appUpdateNotice } = useContent();
  if (loadState.status === 'ready') return <>{children}</>;

  return (
    <SafeAreaView style={gateStyles.safeArea}>
      <ScrollView contentContainerStyle={gateStyles.container}>
        <View style={gateStyles.titleBox}>
          <AppIcon iconName="compass" iconSize={56} iconColor={appColors.primary} />
          <Text accessibilityRole="header" style={gateStyles.title}>
            {germanTexts.appTitle}
          </Text>
        </View>
        {loadState.status === 'loading' || loadState.status === 'downloading' ? (
          <View style={gateStyles.box} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={appColors.primary} accessibilityLabel={text.loadingTitle} />
            <Text style={gateStyles.message}>{text.loadingTitle}</Text>
            {loadState.status === 'downloading' ? (
              <>
                <Text style={gateStyles.progress}>{text.downloadingProgress(loadState.downloadedCount, loadState.totalCount)}</Text>
                <Text style={gateStyles.progress}>{text.downloadingInBackgroundHint}</Text>
              </>
            ) : null}
          </View>
        ) : (
          <View style={gateStyles.box}>
            <Text style={gateStyles.message}>{unavailableMessage(loadState)}</Text>
            {loadState.reason === 'appUpdateRequired' ? <AppUpdateNoticeCard appUpdateNotice={appUpdateNotice} /> : null}
            {loadState.reason === 'waitingForWifi' ? (
              <ActionButton
                buttonSize="big"
                buttonLabel={text.loadAnyway} iconName="cellular"
                accessibilityHint={text.loadAnywayHint}
                onPress={() => void checkForNewContent({ ignoreWifiOnly: true })}
              />
            ) : null}
            <ActionButton
              buttonSize={loadState.reason === 'waitingForWifi' ? 'normal' : 'big'}
              buttonLabel={text.tryAgain} iconName="refresh"
              onPress={() => void checkForNewContent()}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useGateStyles = createThemedStyles((appColors) => ({
  safeArea: { flex: 1, backgroundColor: appColors.background },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', gap: 32 },
  titleBox: { alignItems: 'center', gap: 12 },
  title: { fontFamily: appFonts.display, fontSize: 30, lineHeight: 40, color: appColors.titleText, textAlign: 'center' },
  box: { gap: 18, alignItems: 'stretch' },
  message: { fontSize: 19, lineHeight: 27, color: appColors.text, textAlign: 'center' },
  progress: { fontSize: 18, color: appColors.mutedText, textAlign: 'center' },
}));
