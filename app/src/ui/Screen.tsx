import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appColors } from './theme';

/** Scrollable page with the app's background and an optional fixed footer (e.g. the big «Weiter»). */
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <SafeAreaView style={screenStyles.safeArea} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={screenStyles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={screenStyles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={screenStyles.card}>{children}</View>;
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={screenStyles.heading}>
      {children}
    </Text>
  );
}

export function BodyText({ children, isMuted = false }: { children: ReactNode; isMuted?: boolean }) {
  return <Text style={[screenStyles.bodyText, isMuted && screenStyles.mutedText]}>{children}</Text>;
}

export function NoticeText({ children }: { children: ReactNode }) {
  return <Text style={screenStyles.notice}>{children}</Text>;
}

const screenStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: appColors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  footer: { padding: 16, paddingTop: 8, backgroundColor: appColors.background, borderTopWidth: 1, borderTopColor: appColors.border },
  card: { backgroundColor: appColors.cardBackground, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: appColors.border },
  heading: { fontSize: 24, fontWeight: '700', color: appColors.text },
  bodyText: { fontSize: 18, lineHeight: 26, color: appColors.text },
  mutedText: { color: appColors.mutedText, fontSize: 16 },
  notice: { fontSize: 16, lineHeight: 23, color: appColors.text, backgroundColor: appColors.noticeBackground, padding: 12, borderRadius: 10 },
});
