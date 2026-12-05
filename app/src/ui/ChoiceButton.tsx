import { Pressable } from 'react-native';
import { Text } from './AppText';
import { germanTexts } from '../i18n/de';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles } from './ThemeContext';

export type ChoiceState = 'idle' | 'correct' | 'wrong';

/**
 * One answer option (mini games, Hören zuerst, Lesen, Kurz geübt). Never only colour: a right answer
 * gets ✓ and a solid green outline, a wrong one ✗ and a dashed outline (PRD 2.5, 9).
 */
export function ChoiceButton({ label, state, onPress, isFrench = false }: { label: string; state: ChoiceState; onPress: () => void; isFrench?: boolean }) {
  const choiceStyles = useChoiceStyles();
  const markText = germanTexts.miniGame;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={state === 'correct' ? `${label}: ${markText.correctMark}` : state === 'wrong' ? `${label}: ${markText.wrongMark}` : label}
      accessibilityLanguage={isFrench ? 'fr-FR' : undefined}
      accessibilityState={{ selected: state === 'correct' }}
      onPress={onPress}
      style={[choiceStyles.choice, state === 'correct' && choiceStyles.correctChoice, state === 'wrong' && choiceStyles.wrongChoice]}
    >
      <Text style={choiceStyles.choiceText}>
        {state === 'correct' ? '✓ ' : state === 'wrong' ? '✗ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

const useChoiceStyles = createThemedStyles((appColors) => ({
  choice: {
    minHeight: MINIMUM_TOUCH_SIZE + 8,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    backgroundColor: appColors.cardBackground,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
  },
  correctChoice: { borderColor: appColors.goodWordText, backgroundColor: appColors.goodWordBackground },
  wrongChoice: { borderColor: appColors.controlBorder, borderStyle: 'dashed', backgroundColor: appColors.noticeBackground },
  choiceText: { fontSize: 18, color: appColors.text },
}));
