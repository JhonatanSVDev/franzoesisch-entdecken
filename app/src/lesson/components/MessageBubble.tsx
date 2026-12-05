import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/AppText';
import { createThemedStyles } from '../../ui/ThemeContext';

/** An SMS as on a phone: sender above, rounded bubble with a "tail" corner (Lesen «message», Schreiben). */
export function MessageBubble({ senderName, children }: { senderName: string; children: ReactNode }) {
  const bubbleStyles = useBubbleStyles();
  return (
    <View style={bubbleStyles.wrapper}>
      <Text style={bubbleStyles.sender}>{senderName}</Text>
      <View style={bubbleStyles.bubble}>{children}</View>
    </View>
  );
}

const useBubbleStyles = createThemedStyles((appColors) => ({
  wrapper: { gap: 6, alignItems: 'flex-start' },
  sender: { fontSize: 18, fontWeight: '700', color: appColors.mutedText, marginLeft: 6 },
  bubble: {
    backgroundColor: appColors.messageBubbleBackground,
    borderRadius: 20,
    borderTopLeftRadius: 6,
    paddingVertical: 14,
    paddingHorizontal: 16,
    maxWidth: '94%',
    gap: 4,
  },
}));
