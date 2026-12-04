import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { appColors } from './theme';

export function PracticeCard({ cardTitle, cardSubtitle, children }: { cardTitle: string; cardSubtitle?: string; children: ReactNode }) {
  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.title}>{cardTitle}</Text>
      {cardSubtitle ? <Text style={cardStyles.subtitle}>{cardSubtitle}</Text> : null}
      <View style={cardStyles.content}>{children}</View>
    </View>
  );
}

export function NoticeText({ children }: { children: ReactNode }) {
  return <Text style={cardStyles.notice}>{children}</Text>;
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: appColors.cardBackground,
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: appColors.border,
  },
  title: { fontSize: 20, fontWeight: '700', color: appColors.text },
  subtitle: { fontSize: 15, color: appColors.mutedText, marginTop: 4 },
  content: { marginTop: 14, gap: 12 },
  notice: {
    fontSize: 15,
    color: appColors.mutedText,
    backgroundColor: appColors.noticeBackground,
    padding: 10,
    borderRadius: 10,
  },
});
