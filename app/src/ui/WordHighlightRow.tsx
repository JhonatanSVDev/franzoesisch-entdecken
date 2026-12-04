import { StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import type { DisplayedWord } from '../practice/scoring/resultMapping';
import { appColors } from './theme';

/** Green = went well, soft orange = can be improved, grey = function word (not judged). Never red. */
export function WordHighlightRow({ displayedWords }: { displayedWords: readonly DisplayedWord[] }) {
  return (
    <View style={highlightStyles.row}>
      {displayedWords.map((displayedWord, wordPosition) => {
        return (
          <Text key={`${displayedWord.displayWord}-${wordPosition}`} style={[highlightStyles.word, highlightStyles[displayedWord.displayStatus]]}>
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
  good: { color: appColors.goodWordText, backgroundColor: appColors.goodWordBackground },
  improve: { color: appColors.improveWordText, backgroundColor: appColors.improveWordBackground },
  neutral: { color: appColors.neutralWordText, backgroundColor: appColors.neutralWordBackground },
});
