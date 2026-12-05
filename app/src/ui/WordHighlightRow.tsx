import { View } from 'react-native';
import { germanTexts } from '../i18n/de';
import type { DisplayedWord } from '../practice/scoring/resultMapping';
import { Text } from './AppText';
import { createThemedStyles } from './ThemeContext';

const text = germanTexts.wordFeedback;

/**
 * Green = went well, soft orange = can be improved, grey = function word (not judged). Never red.
 * Never colour alone (PRD 9): good words carry a ✓, words to improve are bold and underlined, and
 * TalkBack reads the status with every word.
 */
export function WordHighlightRow({ displayedWords }: { displayedWords: readonly DisplayedWord[] }) {
  const highlightStyles = useHighlightStyles();
  const hasJudgedWords = displayedWords.some((displayedWord) => displayedWord.displayStatus !== 'neutral');
  return (
    <View style={highlightStyles.container}>
      <View style={highlightStyles.row}>
        {displayedWords.map((displayedWord, wordPosition) => (
          <Text
            key={`${displayedWord.displayWord}-${wordPosition}`}
            accessibilityLabel={`${displayedWord.displayWord}: ${text[displayedWord.displayStatus]}`}
            accessibilityLanguage="fr-FR"
            style={[highlightStyles.word, highlightStyles[displayedWord.displayStatus]]}
          >
            {displayedWord.displayStatus === 'good' ? `${displayedWord.displayWord} ✓` : displayedWord.displayWord}
          </Text>
        ))}
      </View>
      {hasJudgedWords ? (
        <Text style={highlightStyles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {text.legend}
        </Text>
      ) : null}
    </View>
  );
}

const useHighlightStyles = createThemedStyles((appColors) => ({
  container: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  word: { fontSize: 20, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  good: { color: appColors.goodWordText, backgroundColor: appColors.goodWordBackground },
  improve: {
    color: appColors.improveWordText,
    backgroundColor: appColors.improveWordBackground,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  neutral: { color: appColors.neutralWordText, backgroundColor: appColors.neutralWordBackground },
  legend: { fontSize: 18, color: appColors.mutedText },
}));
