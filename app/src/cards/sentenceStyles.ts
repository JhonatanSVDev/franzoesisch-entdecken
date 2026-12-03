import { StyleSheet } from 'react-native';
import { appColors } from '../ui/theme';

export const sentenceStyles = StyleSheet.create({
  referenceSentence: { fontSize: 22, color: appColors.text, lineHeight: 30 },
  translation: { fontSize: 15, color: appColors.mutedText, fontStyle: 'italic' },
  characterQuestion: { fontSize: 21, color: appColors.text, lineHeight: 29 },
  characterName: { fontWeight: '700', color: appColors.primary },
  suggestedAnswer: { fontSize: 18, fontStyle: 'italic', color: appColors.mutedText },
  transcriptLabel: { fontSize: 14, color: appColors.mutedText },
  transcript: { fontSize: 18, color: appColors.text },
  modeInfo: { fontSize: 14, color: appColors.mutedText, lineHeight: 20 },
});
