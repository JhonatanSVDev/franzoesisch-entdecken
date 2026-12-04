import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { spokenLabel } from './accessibilityText';
import { Text } from './AppText';
import { appColors, MINIMUM_TOUCH_SIZE } from './theme';

interface ActionButtonProps {
  buttonLabel: string;
  onPress: () => void;
  /** big = the main action of a screen («Weiter», «Sprechen»). */
  buttonSize?: 'normal' | 'big';
  isHighlighted?: boolean;
  /** One option out of several that is currently chosen (TalkBack says «ausgewählt»). */
  isSelected?: boolean;
  isDisabled?: boolean;
  isBusy?: boolean;
  accessibilityHint?: string;
  /** When the visible label alone is not enough (e.g. «An» → «Tägliche Erinnerung: An»). */
  accessibilityLabel?: string;
}

export function ActionButton({
  buttonLabel,
  onPress,
  buttonSize = 'normal',
  isHighlighted = false,
  isSelected,
  isDisabled = false,
  isBusy = false,
  accessibilityHint,
  accessibilityLabel,
}: ActionButtonProps) {
  const isBig = buttonSize === 'big';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? spokenLabel(buttonLabel)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled || isBusy, busy: isBusy, selected: isSelected }}
      disabled={isDisabled || isBusy}
      onPress={onPress}
      style={({ pressed }) => [
        buttonStyles.button,
        isBig ? buttonStyles.bigButton : buttonStyles.normalButton,
        isHighlighted && buttonStyles.highlighted,
        pressed && buttonStyles.pressed,
        (isDisabled || isBusy) && buttonStyles.disabled,
      ]}
    >
      <View style={buttonStyles.row}>
        {isBusy ? <ActivityIndicator color={isBig ? '#FFFFFF' : appColors.primary} /> : null}
        <Text style={[buttonStyles.label, isBig ? buttonStyles.bigLabel : buttonStyles.normalLabel, isHighlighted && buttonStyles.highlightedLabel]}>
          {buttonLabel}
        </Text>
      </View>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={buttonStyles.buttonRow}>{children}</View>;
}

const buttonStyles = StyleSheet.create({
  button: { borderRadius: 14, alignItems: 'center', justifyContent: 'center', minHeight: MINIMUM_TOUCH_SIZE, minWidth: MINIMUM_TOUCH_SIZE },
  // The outline keeps a button recognisable as a button, not only by its pale background (≥ 3:1).
  normalButton: { backgroundColor: appColors.feedbackBackground, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.5, borderColor: appColors.controlBorder },
  bigButton: { backgroundColor: appColors.primary, paddingVertical: 20, minHeight: 68 },
  highlighted: { backgroundColor: appColors.recording, borderColor: appColors.recording },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontWeight: '600', textAlign: 'center' },
  normalLabel: { color: appColors.primary, fontSize: 17 },
  bigLabel: { color: '#FFFFFF', fontSize: 22 },
  highlightedLabel: { color: '#FFFFFF' },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
