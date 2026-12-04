import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '../ui/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { germanTexts } from '../i18n/de';
import { ActionButton } from '../ui/ActionButton';
import { appColors } from '../ui/theme';
import { useContent } from './ContentContext';

const text = germanTexts.content;

/** Nothing else is shown until lesson content is on the phone (first start). */
export function ContentGate({ children }: { children: ReactNode }) {
  const { loadState, checkForNewContent } = useContent();
  if (loadState.status === 'ready') return <>{children}</>;

  return (
    <SafeAreaView style={gateStyles.container}>
      <Text accessibilityRole="header" style={gateStyles.title}>
        {germanTexts.appTitle}
      </Text>
      {loadState.status === 'loading' || loadState.status === 'downloading' ? (
        <View style={gateStyles.box}>
          <ActivityIndicator size="large" color={appColors.primary} />
          <Text style={gateStyles.message}>{text.loadingTitle}</Text>
          {loadState.status === 'downloading' ? (
            <Text style={gateStyles.progress}>{text.downloadingProgress(loadState.downloadedCount, loadState.totalCount)}</Text>
          ) : null}
        </View>
      ) : (
        <View style={gateStyles.box}>
          <Text style={gateStyles.message}>
            {loadState.reason === 'notConfigured' ? text.notConfigured : loadState.reason === 'offline' ? text.firstDownloadNeedsInternet : text.downloadFailed}
          </Text>
          <ActionButton buttonSize="big" buttonLabel={text.tryAgain} onPress={() => void checkForNewContent()} />
        </View>
      )}
    </SafeAreaView>
  );
}

const gateStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: appColors.background, padding: 24, justifyContent: 'center', gap: 32 },
  title: { fontSize: 30, fontWeight: '700', color: appColors.text, textAlign: 'center' },
  box: { gap: 18, alignItems: 'stretch' },
  message: { fontSize: 19, lineHeight: 27, color: appColors.text, textAlign: 'center' },
  progress: { fontSize: 16, color: appColors.mutedText, textAlign: 'center' },
});
