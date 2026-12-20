/**
 * «Welcher Zug?» (Ep. 9, optionStyle "trainDeparture"): each option is a row of a station departure
 * board — dark, with the time in amber like the Lesen board. Right or not right is shown with a mark
 * (✓ / ✗) and the outline, never by colour alone.
 */
import { Pressable, View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { AppIcon } from '../ui/AppIcon';
import { Text } from '../ui/AppText';
import type { ChoiceState } from '../ui/ChoiceButton';
import { MINIMUM_TOUCH_SIZE } from '../ui/theme';
import { createThemedStyles, useAppColors } from '../ui/ThemeContext';

const text = germanTexts.miniGame;

/** One option of a choice game (ChoiceItemsGame renders it once per option). */
export interface OptionButtonProps {
  optionText: string;
  choiceState: ChoiceState;
  onPress: () => void;
}

export function DepartureOptionButton({ optionText: departureTime, choiceState, onPress }: OptionButtonProps) {
  const departureStyles = useDepartureStyles();
  const appColors = useAppColors();
  const spokenLabel = text.departureOptionLabel(departureTime);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={choiceState === 'correct' ? `${spokenLabel}: ${text.correctMark}` : choiceState === 'wrong' ? `${spokenLabel}: ${text.wrongMark}` : spokenLabel}
      accessibilityState={{ selected: choiceState === 'correct' }}
      onPress={onPress}
      style={({ pressed }) => [
        departureStyles.departureRow,
        choiceState === 'correct' && departureStyles.correctRow,
        choiceState === 'wrong' && departureStyles.wrongRow,
        pressed && departureStyles.pressedRow,
      ]}
    >
      <AppIcon iconName="train-outline" iconSize={26} iconColor={appColors.boardTime} />
      <Text style={departureStyles.departureTime}>{departureTime}</Text>
      <View style={departureStyles.spacer} />
      <Text style={departureStyles.stateMark}>{choiceState === 'correct' ? '✓' : choiceState === 'wrong' ? '✗' : ''}</Text>
    </Pressable>
  );
}

const useDepartureStyles = createThemedStyles((appColors) => ({
  departureRow: {
    minHeight: MINIMUM_TOUCH_SIZE + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: appColors.boardBackground,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  correctRow: { borderColor: appColors.boardTime },
  wrongRow: { borderStyle: 'dashed', borderColor: appColors.boardText, opacity: 0.7 },
  pressedRow: { opacity: 0.85 },
  departureTime: { fontSize: 26, fontWeight: '800', letterSpacing: 1, fontVariant: ['tabular-nums'], color: appColors.boardTime },
  spacer: { flex: 1 },
  stateMark: { fontSize: 24, fontWeight: '800', color: appColors.boardText, minWidth: 24, textAlign: 'center' },
}));
