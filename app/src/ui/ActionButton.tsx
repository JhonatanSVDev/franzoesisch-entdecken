import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { appColors } from './theme';

interface ActionButtonProps {
  buttonLabel: string;
  onPress: () => void;
  buttonSize?: 'normal' | 'big';
  isHighlighted?: boolean;
  isDisabled?: boolean;
  isBusy?: boolean;
}

export function ActionButton({ buttonLabel, onPress, buttonSize = 'normal', isHighlighted = false, isDisabled = false, isBusy = false }: ActionButtonProps) {
  const isBig = buttonSize === 'big';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={buttonLabel}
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
        <Text style={[buttonStyles.label, isBig ? buttonStyles.bigLabel : buttonStyles.normalLabel]}>{buttonLabel}</Text>
      </View>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={buttonStyles.buttonRow}>{children}</View>;
}

const buttonStyles = StyleSheet.create({
  button: { borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  normalButton: { backgroundColor: appColors.feedbackBackground, paddingVertical: 12, paddingHorizontal: 16 },
  bigButton: { backgroundColor: appColors.primary, paddingVertical: 22, minHeight: 72 },
  highlighted: { backgroundColor: appColors.recording },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontWeight: '600' },
  normalLabel: { color: appColors.primary, fontSize: 16 },
  bigLabel: { color: '#FFFFFF', fontSize: 22 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
