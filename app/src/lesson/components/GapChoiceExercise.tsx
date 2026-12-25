import { GAP_MARKER, type GapExercise } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { shuffleChoice } from '../../practice/choiceShuffle';
import { ChoiceButton } from '../../ui/ChoiceButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { Card, NoticeText } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';

/** The gap as the learner sees it: a long line, read as "Lücke" by TalkBack. */
const SHOWN_GAP = '______';

/**
 * Kurz geübt (PRD 4.1 step 4): a French sentence with a gap and options. Once solved, the complete
 * sentence appears with its audio. Also used by the review for grammar items.
 */
export function GapChoiceExercise({ gapExercise, onAnswered }: { gapExercise: Pick<GapExercise, 'instructionGerman' | 'sentenceWithGap' | 'options' | 'correctOptionIndex' | 'solution'>; onAnswered?: (solvedWithoutHelp: boolean) => void }) {
  const gapStyles = useGapStyles();
  const [shuffledChoice] = useState(() => shuffleChoice(gapExercise.options, gapExercise.correctOptionIndex));
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isSolved, setIsSolved] = useState(false);
  const [sentenceStart = '', sentenceEnd = ''] = gapExercise.sentenceWithGap.split(GAP_MARKER);
  const correctOption = gapExercise.options[gapExercise.correctOptionIndex] ?? '';

  function chooseOption(optionIndex: number) {
    if (isSolved) return;
    if (optionIndex === shuffledChoice.correctOptionIndex) {
      setIsSolved(true);
      AccessibilityInfo.announceForAccessibility(`${germanTexts.miniGame.correct} ${gapExercise.solution.sentence.cleanText}`);
      onAnswered?.(wrongOptionIndexes.length === 0);
    } else {
      setWrongOptionIndexes((previousIndexes) => [...previousIndexes, optionIndex]);
      AccessibilityInfo.announceForAccessibility(germanTexts.miniGame.tryAgain);
    }
  }

  return (
    <Card>
      <Text selectable style={gapStyles.instruction}>{gapExercise.instructionGerman}</Text>
      <Text
        selectable
        style={gapStyles.sentence}
        accessibilityLanguage="fr-FR"
        accessibilityLabel={isSolved ? gapExercise.solution.sentence.cleanText : `${sentenceStart} … ${sentenceEnd}`}
      >
        {sentenceStart}
        <Text style={isSolved ? gapStyles.filledGap : gapStyles.openGap}>{isSolved ? correctOption : SHOWN_GAP}</Text>
        {sentenceEnd}
      </Text>
      <View style={gapStyles.optionRow}>
        {shuffledChoice.options.map((optionText, optionIndex) => (
          <View key={optionText} style={gapStyles.option}>
            <ChoiceButton
              label={optionText}
              isFrench
              state={isSolved && optionIndex === shuffledChoice.correctOptionIndex ? 'correct' : wrongOptionIndexes.includes(optionIndex) ? 'wrong' : 'idle'}
              onPress={() => chooseOption(optionIndex)}
            />
          </View>
        ))}
      </View>
      {isSolved ? (
        <>
          <NoticeText>{germanTexts.miniGame.correct}</NoticeText>
          <ListenButtons spokenSentence={gapExercise.solution} />
        </>
      ) : wrongOptionIndexes.length > 0 ? (
        <NoticeText>{germanTexts.miniGame.tryAgain}</NoticeText>
      ) : null}
    </Card>
  );
}

const useGapStyles = createThemedStyles((appColors) => ({
  instruction: { fontSize: 18, fontWeight: '600', color: appColors.mutedText },
  sentence: { fontSize: 22, lineHeight: 32, color: appColors.text, fontWeight: '500' },
  openGap: { color: appColors.primary, fontWeight: '700' },
  filledGap: { color: appColors.goodWordText, fontWeight: '700', textDecorationLine: 'underline' },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  option: { flexGrow: 1, minWidth: 120 },
}));
