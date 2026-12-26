import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { spokenLabel } from './accessibilityText';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { GradientFill } from './GradientFill';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

interface ActionButtonProps {
  buttonLabel: string;
  onPress: () => void;
  /** big = the main action of a screen («Weiter», «Sprechen»): orange gradient. */
  buttonSize?: 'normal' | 'big';
  /** Decorative icon before the label (the label always says what the button does). */
  iconName?: AppIconName;
  /** Icon after the label instead of before it (e.g. the arrow of «Weiter»). */
  isIconAfterLabel?: boolean;
  isHighlighted?: boolean;
  /** One option out of several that is currently chosen (TalkBack says «ausgewählt»). */
  isSelected?: boolean;
  isDisabled?: boolean;
  isBusy?: boolean;
  accessibilityHint?: string;
  /** Too little room for the words (large text, small phone): only the icon; TalkBack still says the label. */
  isLabelHidden?: boolean;
  /** When the visible label alone is not enough (e.g. «An» → «Tägliche Erinnerung: An»). */
  accessibilityLabel?: string;
}

export function ActionButton({
  buttonLabel,
  onPress,
  buttonSize = 'normal',
  iconName,
  isIconAfterLabel = false,
  isHighlighted = false,
  isSelected,
  isDisabled = false,
  isBusy = false,
  accessibilityHint,
  accessibilityLabel,
  isLabelHidden = false,
}: ActionButtonProps) {
  const buttonStyles = useButtonStyles();
  const appColors = useAppColors();
  const isBig = buttonSize === 'big';
  const hasDarkLabel = isBig || isHighlighted;
  const isSingleWord = !/\s/.test(buttonLabel.trim());
  const contentColor = hasDarkLabel ? appColors.onAccentText : appColors.primary;
  const icon = iconName ? <AppIcon iconName={iconName} iconSize={isBig ? 26 : 20} iconColor={contentColor} /> : null;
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
      {isBig && !isHighlighted ? <GradientFill startColor={appColors.accentStart} endColor={appColors.accentEnd} /> : null}
      <View style={buttonStyles.row}>
        {isBusy ? <ActivityIndicator color={contentColor} /> : isIconAfterLabel ? null : icon}
        {isLabelHidden ? null : (
          <Text
            // A single word shrinks a little instead of breaking in two («Weit-er»).
            {...(isSingleWord ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : {})}
            style={[buttonStyles.label, isBig ? buttonStyles.bigLabel : buttonStyles.normalLabel, { color: contentColor }]}
          >
            {buttonLabel}
          </Text>
        )}
        {isIconAfterLabel && !isBusy ? icon : null}
      </View>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  const buttonStyles = useButtonStyles();
  return <View style={buttonStyles.buttonRow}>{children}</View>;
}

const useButtonStyles = createThemedStyles((appColors) => ({
  button: {
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MINIMUM_TOUCH_SIZE,
    minWidth: MINIMUM_TOUCH_SIZE,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  // The outline keeps a button recognisable as a button, not only by its background (≥ 3:1).
  normalButton: {
    backgroundColor: appColors.feedbackBackground,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  bigButton: { paddingVertical: 18, paddingHorizontal: 20, minHeight: 68, backgroundColor: appColors.accentEnd },
  highlighted: { backgroundColor: appColors.recording, borderColor: appColors.recording },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  row: { flexDirection: 'row', maxWidth: '100%', alignItems: 'center', justifyContent: 'center', gap: 10 },
  label: { fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  normalLabel: { fontSize: 18 },
  bigLabel: { fontSize: 21, letterSpacing: 0.3 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
}));
