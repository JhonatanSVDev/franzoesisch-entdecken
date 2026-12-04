/**
 * Shows a French sentence with the visual language code (PRD 2.5):
 * - masculine nominal group in navy, feminine in terracotta; the article is always part of the
 *   group, and an elided l' gets "(m.)" / "(f.)" — colour is never the only signal;
 * - silent letters in a readable grey (contrast ≥ 4.5:1);
 * - a liaison as a subtle arc between the two words.
 * Screen readers read the clean French sentence.
 */
import type { DisplayWord, MarkedSentence } from '@franzoesisch/content-schema';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from './AppText';
import Svg, { Path } from 'react-native-svg';
import { germanTexts } from '../i18n/de';
import { useFontScale } from '../settings/SettingsContext';
import { appColors } from './theme';

export type SentenceTextSize = 'normal' | 'large';

const FONT_SIZE_BY_TEXT_SIZE: Record<SentenceTextSize, number> = { normal: 19, large: 24 };

function colorForWord(displayWord: DisplayWord): string {
  if (!displayWord.genderGroup) return appColors.text;
  return displayWord.genderGroup.gender === 'm' ? appColors.masculine : appColors.feminine;
}

function LiaisonArc({ fontSize }: { fontSize: number }) {
  const arcWidth = Math.round(fontSize * 0.8);
  return (
    <View accessibilityLabel={germanTexts.gender.liaisonAccessibility} style={[sentenceStyles.arcContainer, { width: arcWidth, height: fontSize * 1.35 }]}>
      <Svg width={arcWidth} height={8}>
        <Path d={`M1 1 Q${arcWidth / 2} 9 ${arcWidth - 1} 1`} stroke={appColors.liaisonArc} strokeWidth={1.6} fill="none" />
      </Svg>
    </View>
  );
}

export function MarkedSentenceView({ sentence, textSize = 'normal' }: { sentence: MarkedSentence; textSize?: SentenceTextSize }) {
  const fontSize = FONT_SIZE_BY_TEXT_SIZE[textSize];
  // The text itself is scaled by AppText (learner's choice) and by Android (system text size);
  // the arc and the gaps must grow with the size the letters are really drawn at.
  const learnerFontScale = useFontScale();
  const { fontScale: systemFontScale } = useWindowDimensions();
  const drawnFontSize = fontSize * learnerFontScale * systemFontScale;
  return (
    <View accessible accessibilityLabel={sentence.cleanText} accessibilityLanguage="fr-FR" style={sentenceStyles.sentenceRow}>
      {sentence.words.map((displayWord, wordPosition) => {
        const wordColor = colorForWord(displayWord);
        const trailingPunctuation = displayWord.trailingText.trimEnd();
        const hasSpaceAfter = displayWord.trailingText !== trailingPunctuation;
        return (
          <View key={wordPosition} style={sentenceStyles.wordWithGap}>
            <Text style={[sentenceStyles.word, { fontSize, lineHeight: fontSize * 1.35, color: wordColor }, displayWord.genderGroup && sentenceStyles.genderWord]}>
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

const sentenceStyles = StyleSheet.create({
  sentenceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  wordWithGap: { flexDirection: 'row', alignItems: 'flex-end' },
  word: { fontWeight: '500' },
  genderWord: { fontWeight: '700' },
  // Grey and slanted: the shape also marks the silent letters, not the colour alone.
  silentLetters: { color: appColors.silentLetters, fontWeight: '400', fontStyle: 'italic' },
  genderLabel: { color: appColors.mutedText, fontWeight: '400' },
  arcContainer: { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 1 },
});
