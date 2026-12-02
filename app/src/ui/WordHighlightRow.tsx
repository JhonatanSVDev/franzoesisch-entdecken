import { StyleSheet, Text, View } from 'react-native';
import type { DisplayedWord } from '../scoring/resultMapping';
import { appColors } from './theme';

/** Green = went well, soft orange = can be improved. Never red. */
export function WordHighlightRow({ displayedWords }: { displayedWords: readonly DisplayedWord[] }) {
  return (
    <View style={highlightStyles.row}>
      {displayedWords.map((displayedWord, wordPosition) => {
        const isGood = displayedWord.displayStatus === 'good';
        return (
          <Text
            key={`${displayedWord.displayWord}-${wordPosition}`}
            style={[highlightStyles.word, isGood ? highlightStyles.goodWord : highlightStyles.improveWord]}
          >
            {displayedWord.displayWord}
          </Text>
        );
      })}
    </View>
  );
}

const highlightStyles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  word: { fontSize: 20, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  goodWord: { color: appColors.goodWordText, backgroundColor: appColors.goodWordBackground },
  improveWord: { color: appColors.improveWordText, backgroundColor: appColors.improveWordBackground },
});
