import { Pressable, StyleSheet, Text, View } from 'react-native';
import { practiceSentences } from '../content/spikeContent';
import { appColors } from './theme';

interface SentencePickerProps {
  selectedSentenceIndex: number;
  onSelectSentence: (sentenceIndex: number) => void;
  sentenceLabel: string;
}

/** ◀ Sentence 3/10 · A1 ▶ — chooses the sentence used by cards 1 and 2. */
export function SentencePicker({ selectedSentenceIndex, onSelectSentence, sentenceLabel }: SentencePickerProps) {
  const sentenceCount = practiceSentences.length;
  const selectedSentence = practiceSentences[selectedSentenceIndex];
  const goToSentence = (sentenceOffset: number) =>
    onSelectSentence((selectedSentenceIndex + sentenceOffset + sentenceCount) % sentenceCount);

  return (
    <View style={pickerStyles.picker}>
      <Pressable accessibilityRole="button" accessibilityLabel="previous" onPress={() => goToSentence(-1)} style={pickerStyles.arrowButton}>
        <Text style={pickerStyles.arrow}>◀</Text>
      </Pressable>
      <Text style={pickerStyles.label}>
        {sentenceLabel} {selectedSentenceIndex + 1}/{sentenceCount} · {selectedSentence?.level}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="next" onPress={() => goToSentence(1)} style={pickerStyles.arrowButton}>
        <Text style={pickerStyles.arrow}>▶</Text>
      </Pressable>
    </View>
  );
}

const pickerStyles = StyleSheet.create({
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: appColors.cardBackground,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: appColors.border,
    marginBottom: 14,
  },
  arrowButton: { paddingVertical: 14, paddingHorizontal: 22 },
  arrow: { fontSize: 22, color: appColors.primary },
  label: { fontSize: 18, fontWeight: '600', color: appColors.text },
});
