/**
 * Shows a French sentence with the visual language code (PRD 2.5):
 * - masculine nominal group in navy, feminine in terracotta; the article is always part of the
 *   group, and an elided l' gets "(m.)" / "(f.)" — colour is never the only signal;
 * - silent letters in a readable grey (contrast ≥ 4.5:1);
 * - a liaison as a thin arc under the two joined words.
 * Screen readers read the clean French sentence. A tap on a word opens the dictionary sheet.
 */
import type { DisplayWord, MarkedSentence } from '@franzoesisch/content-schema';
import { useWindowDimensions, View } from 'react-native';
import { isFrenchWord } from '../dictionary/frenchDictionary';
import { useWordLookup } from '../dictionary/WordLookupContext';
import { Text } from './AppText';
import Svg, { Path } from 'react-native-svg';
import { germanTexts } from '../i18n/de';
import { useFontScale } from '../settings/SettingsContext';
import { createThemedStyles, useAppColors } from './ThemeContext';
import type { AppColors } from './theme';

export type SentenceTextSize = 'normal' | 'large';

const FONT_SIZE_BY_TEXT_SIZE: Record<SentenceTextSize, number> = { normal: 19, large: 24 };

function colorForWord(displayWord: DisplayWord, appColors: AppColors): string {
  if (!displayWord.genderGroup) return appColors.text;
  return displayWord.genderGroup.gender === 'm' ? appColors.masculine : appColors.feminine;
}

/**
 * Liaison (PRD 2.5, 9): a thin arc *under* the end of one word and the start of the next (‿), not a
 * line in the gap. The gap keeps the width of a normal space; the arc reaches into both words.
 */
function LiaisonArc({ fontSize }: { fontSize: number }) {
  const appColors = useAppColors();
  const gapWidth = fontSize * 0.3;
  const overlap = fontSize * 0.38;
  const arcWidth = gapWidth + 2 * overlap;
  const arcHeight = Math.max(8, fontSize * 0.42);
  const strokeWidth = Math.max(1.8, fontSize * 0.09);
  const arcPath = `M${strokeWidth} ${strokeWidth} Q${arcWidth / 2} ${arcHeight * 2 - strokeWidth * 3} ${arcWidth - strokeWidth} ${strokeWidth}`;
  return (
    <View accessibilityLabel={germanTexts.gender.liaisonAccessibility} style={{ width: gapWidth, height: fontSize * 1.35 }}>
      <Svg width={arcWidth} height={arcHeight} style={{ position: 'absolute', left: -overlap, top: fontSize * 1.12 }}>
        <Path d={arcPath} stroke={appColors.liaisonArc} strokeWidth={strokeWidth} strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

export function MarkedSentenceView({
  sentence,
  textSize = 'normal',
  isWordLookupEnabled = true,
}: {
  sentence: MarkedSentence;
  textSize?: SentenceTextSize;
  /** false while the meaning is exactly what is being asked. */
  isWordLookupEnabled?: boolean;
}) {
  const lookUpWord = useWordLookup();
  const sentenceStyles = useSentenceStyles();
  const appColors = useAppColors();
  const fontSize = FONT_SIZE_BY_TEXT_SIZE[textSize];
  // The text itself is scaled by AppText (learner's choice) and by Android (system text size);
  // the arc and the gaps must grow with the size the letters are really drawn at.
  const learnerFontScale = useFontScale();
  const { fontScale: systemFontScale } = useWindowDimensions();
  const drawnFontSize = fontSize * learnerFontScale * systemFontScale;
  return (
    <View
      accessible
      accessibilityLabel={sentence.cleanText}
      accessibilityLanguage="fr-FR"
      style={[sentenceStyles.sentenceRow, sentence.words.some((displayWord) => displayWord.liaisonToNext) && { paddingBottom: drawnFontSize * 0.3, rowGap: drawnFontSize * 0.3 }]}
    >
      {sentence.words.map((displayWord, wordPosition) => {
        const wordColor = colorForWord(displayWord, appColors);
        const trailingPunctuation = displayWord.trailingText.trimEnd();
        const hasSpaceAfter = displayWord.trailingText !== trailingPunctuation;
        const wordText = displayWord.segments.map((textSegment) => textSegment.text).join('');
        const openMeaning = isWordLookupEnabled && lookUpWord && isFrenchWord(wordText) ? () => lookUpWord(wordText, sentence.cleanText) : undefined;
        return (
          <View key={wordPosition} style={sentenceStyles.wordWithGap}>
            <Text onPress={openMeaning} style={[sentenceStyles.word, { fontSize, lineHeight: fontSize * 1.35, color: wordColor }, displayWord.genderGroup && sentenceStyles.genderWord]}>
              {displayWord.leadingText}
              {displayWord.segments.map((textSegment, segmentPosition) => (
                <Text key={segmentPosition} style={textSegment.isSilent ? sentenceStyles.silentLetters : undefined}>
                  {textSegment.text}
                </Text>
              ))}
              {displayWord.showsGenderLabel && displayWord.genderGroup ? (
                <Text style={[sentenceStyles.genderLabel, { fontSize: fontSize * 0.7 }]}>
                  {displayWord.genderGroup.gender === 'm' ? ` ${germanTexts.gender.masculineLabel} ` : ` ${germanTexts.gender.feminineLabel} `}
                </Text>
              ) : null}
              <Text style={{ color: appColors.text }}>{trailingPunctuation}</Text>
            </Text>
            {displayWord.liaisonToNext ? (
              <LiaisonArc fontSize={drawnFontSize} />
            ) : hasSpaceAfter ? (
              <View style={{ width: drawnFontSize * 0.3 }} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useSentenceStyles = createThemedStyles((appColors) => ({
  sentenceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  wordWithGap: { flexDirection: 'row', alignItems: 'flex-end' },
  word: { fontWeight: '500' },
  genderWord: { fontWeight: '700' },
  // Grey and slanted: the shape also marks the silent letters, not the colour alone.
  silentLetters: { color: appColors.silentLetters, fontWeight: '400', fontStyle: 'italic' },
  genderLabel: { color: appColors.mutedText, fontWeight: '400' },
}));
